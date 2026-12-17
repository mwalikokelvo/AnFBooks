package com.thingsbook.library;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OnnxValue;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import android.media.AudioFormat;
import android.media.MediaCodec;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.nio.LongBuffer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Real Kevo pack voices on Android: Chatterbox Nano (ONNX q4, MIT) clones
 * each shipped pack sample — Cart, Grandpa, Dav, Burt and the rest — and
 * narrates in that voice. This is the same four-graph pipeline that was
 * proofed off-device before this code was written: speech_encoder takes
 * the sample (24 kHz mono) and returns the conditioning, embed_tokens +
 * language_model generate speech tokens greedily with a 1.2 repetition
 * penalty, and conditional_decoder renders 24 kHz audio. The conditioning
 * is cached per voice, so the encoder runs once per voice per launch.
 *
 * <p>Honest limits: synthesis speed on a phone is UNVERIFIED until the
 * user hears it on a real device, and a chunk can take a while — the
 * reader prepares the next passages ahead and says so. Cancellation is
 * checked between language-model steps; the final decoder call for a
 * chunk cannot be interrupted once it starts.
 */
final class ChatterboxEngine {
    private static final int SAMPLE_RATE = 24000;
    private static final int START = 6561;
    private static final int STOP = 6562;
    private static final int SILENCE = 4299;
    private static final int LAYERS = 12;
    private static final int KV_HEADS = 12;
    private static final int HEAD_DIM = 64;
    private static final int HIDDEN = 768;
    private static final int MAX_NEW_TOKENS = 512;
    private static final float REPETITION_PENALTY = 1.2f;

    interface Cancelled {
        boolean cancelled();
    }

    /** Per-voice conditioning from the speech encoder, cached in memory. */
    private static final class Condition {
        float[] condEmb;
        long condSeq;
        long[] promptTokens;
        float[] speakerEmb;
        float[] speakerFeatures;
        long featureSeq;
    }

    private final OrtEnvironment env;
    private final OrtSession encoder;
    private final OrtSession embed;
    private final OrtSession languageModel;
    private final OrtSession decoder;
    private final ChatterboxTokenizer tokenizer;
    private final Map<String, Condition> conditions = new ConcurrentHashMap<>();
    private volatile boolean closed;

    private ChatterboxEngine(
            OrtEnvironment env,
            OrtSession encoder,
            OrtSession embed,
            OrtSession languageModel,
            OrtSession decoder,
            ChatterboxTokenizer tokenizer) {
        this.env = env;
        this.encoder = encoder;
        this.embed = embed;
        this.languageModel = languageModel;
        this.decoder = decoder;
        this.tokenizer = tokenizer;
    }

    static ChatterboxEngine open(File modelDir) throws Exception {
        OrtEnvironment env = OrtEnvironment.getEnvironment();
        int threads = Math.max(2, Math.min(4, Runtime.getRuntime().availableProcessors()));
        OrtSession.SessionOptions options = new OrtSession.SessionOptions();
        options.setIntraOpNumThreads(threads);
        options.setInterOpNumThreads(1);
        options.setOptimizationLevel(OrtSession.SessionOptions.OptLevel.ALL_OPT);
        File onnx = new File(modelDir, "onnx");
        OrtSession encoder = null;
        OrtSession embed = null;
        OrtSession languageModel = null;
        OrtSession decoder = null;
        try {
            encoder = env.createSession(new File(onnx, "speech_encoder_q4.onnx").getPath(), options);
            embed = env.createSession(new File(onnx, "embed_tokens_q4.onnx").getPath(), options);
            languageModel =
                    env.createSession(new File(onnx, "language_model_q4.onnx").getPath(), options);
            decoder =
                    env.createSession(
                            new File(onnx, "conditional_decoder_q4.onnx").getPath(), options);
            ChatterboxTokenizer tokenizer =
                    new ChatterboxTokenizer(new File(modelDir, "tokenizer.json"));
            return new ChatterboxEngine(env, encoder, embed, languageModel, decoder, tokenizer);
        } catch (Exception | LinkageError e) {
            closeQuietly(encoder);
            closeQuietly(embed);
            closeQuietly(languageModel);
            closeQuietly(decoder);
            throw e;
        } finally {
            options.close();
        }
    }

    private static void closeQuietly(OrtSession session) {
        if (session != null) {
            try {
                session.close();
            } catch (Exception ignored) {
            }
        }
    }

    void close() {
        closed = true;
        conditions.clear();
        closeQuietly(encoder);
        closeQuietly(embed);
        closeQuietly(languageModel);
        closeQuietly(decoder);
    }

    /**
     * Warms one pack voice: decodes its shipped sample and runs the speech
     * encoder once, caching the conditioning for narration.
     */
    void warm(String voice, File sampleMp3) throws Exception {
        condition(voice, sampleMp3);
    }

    private Condition condition(String voice, File sampleMp3) throws Exception {
        Condition cached = conditions.get(voice);
        if (cached != null) return cached;
        float[] audio = decodeTo24kMono(sampleMp3);
        Map<String, OnnxTensor> inputs = new HashMap<>();
        inputs.put(
                "audio_values",
                OnnxTensor.createTensor(
                        env, FloatBuffer.wrap(audio), new long[] {1, audio.length}));
        try (OrtSession.Result result = encoder.run(inputs)) {
            Condition condition = new Condition();
            OnnxTensor cond = (OnnxTensor) result.get(0);
            condition.condSeq = cond.getInfo().getShape()[1];
            condition.condEmb = floats(cond);
            LongBuffer prompt = ((OnnxTensor) result.get(1)).getLongBuffer();
            condition.promptTokens = new long[prompt.remaining()];
            prompt.get(condition.promptTokens);
            condition.speakerEmb = floats((OnnxTensor) result.get(2));
            OnnxTensor features = (OnnxTensor) result.get(3);
            condition.featureSeq = features.getInfo().getShape()[1];
            condition.speakerFeatures = floats(features);
            if (condition.condEmb.length != condition.condSeq * HIDDEN
                    || condition.speakerEmb.length != 192
                    || condition.promptTokens.length == 0) {
                throw new IOException("The pack voice could not be prepared from its sample.");
            }
            conditions.put(voice, condition);
            return condition;
        } finally {
            for (OnnxTensor tensor : inputs.values()) tensor.close();
        }
    }

    private static float[] floats(OnnxTensor tensor) {
        FloatBuffer buffer = tensor.getFloatBuffer().duplicate();
        float[] out = new float[buffer.remaining()];
        buffer.get(out);
        return out;
    }

    /** Narrates one chunk (the reader sends at most ~100 characters). */
    float[] synthesize(String voice, File sampleMp3, String text, Cancelled cancelled)
            throws Exception {
        if (closed) throw new IOException("The pack voice engine is closed.");
        Condition condition = condition(voice, sampleMp3);
        int[] textIds = tokenizer.encode(text);
        List<Long> generated = new ArrayList<>();
        generated.add((long) START);
        boolean[] seen = new boolean[8192];
        seen[START] = true;

        List<OrtSession.Result> keepAlive = new ArrayList<>();
        List<OnnxTensor> owned = new ArrayList<>();
        try {
            Map<String, OnnxTensor> past = new HashMap<>();
            for (int layer = 0; layer < LAYERS; layer++) {
                for (String kind : new String[] {"key", "value"}) {
                    OnnxTensor empty =
                            OnnxTensor.createTensor(
                                    env,
                                    FloatBuffer.allocate(0),
                                    new long[] {1, KV_HEADS, 0, HEAD_DIM});
                    owned.add(empty);
                    past.put("past_key_values." + layer + "." + kind, empty);
                }
            }
            long totalSeq = 0;
            boolean stopped = false;
            for (int step = 0; step < MAX_NEW_TOKENS; step++) {
                if (cancelled != null && cancelled.cancelled()) {
                    throw new IOException("Personal narration cancelled.");
                }
                float[] embeds;
                long seq;
                if (step == 0) {
                    float[] textEmb = embed(textIds);
                    seq = condition.condSeq + textIds.length;
                    embeds = new float[(int) (seq * HIDDEN)];
                    System.arraycopy(condition.condEmb, 0, embeds, 0, condition.condEmb.length);
                    System.arraycopy(
                            textEmb, 0, embeds, condition.condEmb.length, textEmb.length);
                } else {
                    embeds = embed(new int[] {(int) (long) generated.get(generated.size() - 1)});
                    seq = 1;
                }
                totalSeq += seq;
                long[] attention = new long[(int) totalSeq];
                Arrays.fill(attention, 1L);
                long[] positions = new long[(int) seq];
                for (int i = 0; i < seq; i++) positions[i] = totalSeq - seq + i;

                Map<String, OnnxTensor> inputs = new HashMap<>(past);
                OnnxTensor embedsTensor =
                        OnnxTensor.createTensor(
                                env, FloatBuffer.wrap(embeds), new long[] {1, seq, HIDDEN});
                OnnxTensor attentionTensor =
                        OnnxTensor.createTensor(
                                env, LongBuffer.wrap(attention), new long[] {1, totalSeq});
                OnnxTensor positionTensor =
                        OnnxTensor.createTensor(
                                env, LongBuffer.wrap(positions), new long[] {1, seq});
                owned.add(embedsTensor);
                owned.add(attentionTensor);
                owned.add(positionTensor);
                inputs.put("inputs_embeds", embedsTensor);
                inputs.put("attention_mask", attentionTensor);
                inputs.put("position_ids", positionTensor);

                OrtSession.Result result = languageModel.run(inputs);
                keepAlive.add(result);
                OnnxTensor logitsTensor = (OnnxTensor) result.get(0);
                long[] logitShape = logitsTensor.getInfo().getShape();
                int vocab = (int) logitShape[2];
                FloatBuffer logits = logitsTensor.getFloatBuffer().duplicate();
                int offset = (int) ((logitShape[1] - 1) * vocab);
                int best = -1;
                float bestScore = Float.NEGATIVE_INFINITY;
                for (int i = 0; i < vocab; i++) {
                    float score = logits.get(offset + i);
                    if (i < seen.length && seen[i]) {
                        score = score < 0 ? score * REPETITION_PENALTY
                                : score / REPETITION_PENALTY;
                    }
                    if (score > bestScore) {
                        bestScore = score;
                        best = i;
                    }
                }
                if (best < 0) throw new IOException("The pack voice returned no speech.");
                generated.add((long) best);
                if (best < seen.length) seen[best] = true;
                if (best == STOP) {
                    stopped = true;
                    break;
                }
                past = new HashMap<>();
                for (int layer = 0; layer < LAYERS; layer++) {
                    past.put(
                            "past_key_values." + layer + ".key",
                            (OnnxTensor) result.get(1 + layer * 2));
                    past.put(
                            "past_key_values." + layer + ".value",
                            (OnnxTensor) result.get(2 + layer * 2));
                }
            }
            int speechCount = generated.size() - 1 - (stopped ? 1 : 0);
            if (speechCount <= 0) throw new IOException("The pack voice returned no speech.");
            long[] decoderTokens =
                    new long[condition.promptTokens.length + speechCount + 3];
            System.arraycopy(
                    condition.promptTokens, 0, decoderTokens, 0, condition.promptTokens.length);
            for (int i = 0; i < speechCount; i++) {
                decoderTokens[condition.promptTokens.length + i] = generated.get(1 + i);
            }
            Arrays.fill(
                    decoderTokens,
                    condition.promptTokens.length + speechCount,
                    decoderTokens.length,
                    SILENCE);
            if (cancelled != null && cancelled.cancelled()) {
                throw new IOException("Personal narration cancelled.");
            }
            Map<String, OnnxTensor> inputs = new HashMap<>();
            OnnxTensor tokensTensor =
                    OnnxTensor.createTensor(
                            env,
                            LongBuffer.wrap(decoderTokens),
                            new long[] {1, decoderTokens.length});
            OnnxTensor speakerTensor =
                    OnnxTensor.createTensor(
                            env,
                            FloatBuffer.wrap(condition.speakerEmb),
                            new long[] {1, condition.speakerEmb.length});
            OnnxTensor featuresTensor =
                    OnnxTensor.createTensor(
                            env,
                            FloatBuffer.wrap(condition.speakerFeatures),
                            new long[] {1, condition.featureSeq, 80});
            owned.add(tokensTensor);
            owned.add(speakerTensor);
            owned.add(featuresTensor);
            inputs.put("speech_tokens", tokensTensor);
            inputs.put("speaker_embeddings", speakerTensor);
            inputs.put("speaker_features", featuresTensor);
            try (OrtSession.Result result = decoder.run(inputs)) {
                float[] waveform = floats((OnnxTensor) result.get(0));
                if (waveform.length == 0) {
                    throw new IOException("The pack voice returned no audio.");
                }
                return waveform;
            }
        } finally {
            for (int i = keepAlive.size() - 1; i >= 0; i--) keepAlive.get(i).close();
            for (OnnxTensor tensor : owned) tensor.close();
        }
    }

    private float[] embed(int[] ids) throws Exception {
        long[] longIds = new long[ids.length];
        for (int i = 0; i < ids.length; i++) longIds[i] = ids[i];
        Map<String, OnnxTensor> inputs = new HashMap<>();
        OnnxTensor tensor =
                OnnxTensor.createTensor(
                        env, LongBuffer.wrap(longIds), new long[] {1, ids.length});
        inputs.put("input_ids", tensor);
        try (OrtSession.Result result = embed.run(inputs)) {
            return floats((OnnxTensor) result.get(0));
        } finally {
            tensor.close();
        }
    }

    /**
     * Decodes a shipped sample (MP3 via the device codec, PCM WAV directly), downmixes to mono
     * and resamples to 24 kHz for the speech encoder. Linear resampling is
     * enough for voice conditioning; the sample itself is never altered.
     */
    static float[] decodeTo24kMono(File mp3) throws Exception {
        float[] wav = decodePcmWav(mp3);
        if (wav != null) return wav;
        MediaExtractor extractor = new MediaExtractor();
        MediaCodec codec = null;
        try (FileInputStream in = new FileInputStream(mp3)) {
            extractor.setDataSource(in.getFD());
            int track = -1;
            MediaFormat format = null;
            for (int i = 0; i < extractor.getTrackCount(); i++) {
                MediaFormat candidate = extractor.getTrackFormat(i);
                String mime = candidate.getString(MediaFormat.KEY_MIME);
                if (mime != null && mime.startsWith("audio/")) {
                    track = i;
                    format = candidate;
                    break;
                }
            }
            if (track < 0 || format == null) {
                throw new IOException("The pack voice sample could not be read.");
            }
            extractor.selectTrack(track);
            String mime = format.getString(MediaFormat.KEY_MIME);
            format.setInteger(
                    MediaFormat.KEY_PCM_ENCODING, AudioFormat.ENCODING_PCM_16BIT);
            codec = MediaCodec.createDecoderByType(mime);
            codec.configure(format, null, null, 0);
            codec.start();
            int sampleRate = format.getInteger(MediaFormat.KEY_SAMPLE_RATE);
            int channels = format.containsKey(MediaFormat.KEY_CHANNEL_COUNT)
                    ? format.getInteger(MediaFormat.KEY_CHANNEL_COUNT)
                    : 1;
            List<Float> mono = new ArrayList<>();
            MediaCodec.BufferInfo info = new MediaCodec.BufferInfo();
            boolean inputDone = false;
            boolean outputDone = false;
            long deadline = System.currentTimeMillis() + 30000;
            while (!outputDone) {
                if (System.currentTimeMillis() > deadline) {
                    throw new IOException("The pack voice sample took too long to prepare.");
                }
                if (!inputDone) {
                    int index = codec.dequeueInputBuffer(10000);
                    if (index >= 0) {
                        ByteBuffer buffer = codec.getInputBuffer(index);
                        buffer.clear();
                        int size = extractor.readSampleData(buffer, 0);
                        if (size < 0) {
                            codec.queueInputBuffer(
                                    index, 0, 0, 0, MediaCodec.BUFFER_FLAG_END_OF_STREAM);
                            inputDone = true;
                        } else {
                            codec.queueInputBuffer(
                                    index, 0, size, extractor.getSampleTime(), 0);
                            extractor.advance();
                        }
                    }
                }
                int index = codec.dequeueOutputBuffer(info, 10000);
                if (index == MediaCodec.INFO_OUTPUT_FORMAT_CHANGED) {
                    MediaFormat out = codec.getOutputFormat();
                    sampleRate = out.getInteger(MediaFormat.KEY_SAMPLE_RATE);
                    if (out.containsKey(MediaFormat.KEY_CHANNEL_COUNT)) {
                        channels = out.getInteger(MediaFormat.KEY_CHANNEL_COUNT);
                    }
                } else if (index >= 0) {
                    ByteBuffer buffer = codec.getOutputBuffer(index);
                    if (buffer != null && info.size > 0) {
                        buffer.position(info.offset);
                        buffer.limit(info.offset + info.size);
                        buffer.order(ByteOrder.LITTLE_ENDIAN);
                        int frames = info.size / (2 * Math.max(1, channels));
                        for (int frame = 0; frame < frames; frame++) {
                            float sum = 0;
                            for (int channel = 0; channel < channels; channel++) {
                                sum += buffer.getShort() / 32768f;
                            }
                            mono.add(sum / Math.max(1, channels));
                            if (mono.size() > sampleRate * 20) break;
                        }
                    }
                    codec.releaseOutputBuffer(index, false);
                    if ((info.flags & MediaCodec.BUFFER_FLAG_END_OF_STREAM) != 0) {
                        outputDone = true;
                    }
                }
            }
            if (mono.isEmpty() || sampleRate <= 0) {
                throw new IOException("The pack voice sample could not be read.");
            }
            float[] source = new float[mono.size()];
            for (int i = 0; i < source.length; i++) source[i] = mono.get(i);
            return resample(source, sampleRate, SAMPLE_RATE);
        } finally {
            if (codec != null) {
                try {
                    codec.stop();
                } catch (Exception ignored) {
                }
                codec.release();
            }
            extractor.release();
        }
    }

    /**
     * A shipped lossless PCM WAV sample (Aust: 48 kHz mono s16le, the user's
     * original), parsed directly: MediaCodec has no dependable audio/raw
     * decoder across devices. Returns null for anything that is not a plain
     * 16-bit PCM RIFF/WAVE file, so MP3 samples keep the device-codec path.
     * Same 20-second conditioning cap and 24 kHz resample as that path.
     */
    static float[] decodePcmWav(File file) throws Exception {
        if (file.length() < 44 || file.length() > 16 * 1024 * 1024) return null;
        byte[] bytes = new byte[(int) file.length()];
        try (FileInputStream in = new FileInputStream(file)) {
            int at = 0;
            while (at < bytes.length) {
                int n = in.read(bytes, at, bytes.length - at);
                if (n < 0) return null;
                at += n;
            }
        }
        if (bytes.length < 44 || bytes.length > 16 * 1024 * 1024
                || !"RIFF".equals(new String(bytes, 0, 4, java.nio.charset.StandardCharsets.US_ASCII))
                || !"WAVE".equals(new String(bytes, 8, 4, java.nio.charset.StandardCharsets.US_ASCII))) {
            return null;
        }
        ByteBuffer buffer = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
        int format = 0, channels = 0, sampleRate = 0, bits = 0, dataAt = -1, dataBytes = 0;
        for (int at = 12; at + 8 <= bytes.length; ) {
            String chunk = new String(bytes, at, 4, java.nio.charset.StandardCharsets.US_ASCII);
            long size = buffer.getInt(at + 4) & 0xffffffffL;
            if (size > bytes.length) return null;
            if ("fmt ".equals(chunk) && size >= 16 && at + 8 + 16 <= bytes.length) {
                format = buffer.getShort(at + 8);
                channels = buffer.getShort(at + 10);
                sampleRate = buffer.getInt(at + 12);
                bits = buffer.getShort(at + 22);
            } else if ("data".equals(chunk)) {
                dataAt = at + 8;
                dataBytes = (int) Math.min(size, bytes.length - dataAt);
            }
            at += 8 + size + (size % 2);
        }
        if (format != 1 || bits != 16 || channels < 1 || channels > 2
                || sampleRate < 8000 || sampleRate > 192000 || dataAt < 0) {
            return null;
        }
        int frames = Math.min(dataBytes / (2 * channels), sampleRate * 20);
        if (frames == 0) return null;
        float[] mono = new float[frames];
        for (int frame = 0; frame < frames; frame++) {
            float sum = 0;
            for (int channel = 0; channel < channels; channel++) {
                sum += buffer.getShort(dataAt + (frame * channels + channel) * 2) / 32768f;
            }
            mono[frame] = sum / channels;
        }
        return resample(mono, sampleRate, SAMPLE_RATE);
    }

    static float[] resample(float[] source, int fromRate, int toRate) {
        if (fromRate == toRate) return source;
        int outLength = (int) ((long) source.length * toRate / fromRate);
        float[] out = new float[outLength];
        double step = (double) fromRate / toRate;
        for (int i = 0; i < outLength; i++) {
            double at = i * step;
            int index = (int) at;
            double fraction = at - index;
            float first = source[Math.min(index, source.length - 1)];
            float second = source[Math.min(index + 1, source.length - 1)];
            out[i] = (float) (first + (second - first) * fraction);
        }
        return out;
    }
}
