package com.thingsbook.library;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The Chatterbox Nano text tokenizer, in plain Java: the GPT-2 byte-level
 * BPE that the pinned tokenizer.json describes (vocab + merges are read from
 * that downloaded, checksum-pinned file; nothing is baked in except the
 * added special tokens, which the tests pin). Encoding appends the two
 * end-of-text ids (50256) the model expects, exactly as the reference
 * tokenizer does. Verified against the reference tokenizer's ids for
 * sample sentences in work/tests/chatterbox-pack-voices.cjs (which runs
 * this class on a desktop JVM when one is available) and in CI.
 */
final class ChatterboxTokenizer {
    static final int END_OF_TEXT = 50256;

    // Added tokens of the pinned tokenizer.json, id -> content. A book that
    // literally contains "[laugh]" therefore reads with that cue, the same
    // as the reference tokenizer would encode it.
    private static final String[] ADDED = {
        "<|endoftext|>", "[angry]", "[fear]", "[surprised]", "[whispering]",
        "[advertisement]", "[dramatic]", "[narration]", "[crying]", "[happy]",
        "[sarcastic]", "[clear throat]", "[sigh]", "[shush]", "[cough]",
        "[groan]", "[sniff]", "[gasp]", "[chuckle]", "[laugh]",
    };

    // The GPT-2 pre-tokenizer pattern the ByteLevel pre-tokenizer uses.
    private static final Pattern PRE_TOKEN = Pattern.compile(
            "'s|'t|'re|'ve|'m|'ll|'d| ?\\p{L}+| ?\\p{N}+| ?[^\\s\\p{L}\\p{N}]+|\\s+(?!\\S)|\\s+",
            Pattern.UNICODE_CHARACTER_CLASS);

    private static final char[] BYTE_TO_CHAR = new char[256];
    static {
        boolean[] direct = new boolean[256];
        for (int i = '!'; i <= '~'; i++) direct[i] = true;
        for (int i = 161; i <= 172; i++) direct[i] = true;
        for (int i = 174; i <= 255; i++) direct[i] = true;
        int next = 256;
        for (int i = 0; i < 256; i++) BYTE_TO_CHAR[i] = (char) (direct[i] ? i : next++);
    }

    private final Map<String, Integer> vocab = new HashMap<>();
    private final Map<String, Integer> mergeRanks = new HashMap<>();
    private final Map<String, int[]> cache = new HashMap<>();

    ChatterboxTokenizer(File tokenizerJson) throws IOException {
        String json;
        try (InputStream in = new FileInputStream(tokenizerJson)) {
            byte[] bytes = new byte[(int) tokenizerJson.length()];
            int read = 0;
            while (read < bytes.length) {
                int n = in.read(bytes, read, bytes.length - read);
                if (n == -1) break;
                read += n;
            }
            if (read != bytes.length) throw new IOException("The voice tokenizer file is incomplete.");
            json = new String(bytes, StandardCharsets.UTF_8);
        }
        parseVocab(json);
        parseMerges(json);
        if (vocab.size() < 50000 || mergeRanks.size() < 49000) {
            throw new IOException("The voice tokenizer file could not be read.");
        }
    }

    /** Text -> token ids, with the two end-of-text ids appended. */
    int[] encode(String text) {
        List<Integer> ids = new ArrayList<>();
        int start = 0;
        while (start < text.length()) {
            int at = -1;
            int added = -1;
            for (int i = 0; i < ADDED.length; i++) {
                int found = text.indexOf(ADDED[i], start);
                if (found >= 0 && (at < 0 || found < at
                        || (found == at && ADDED[i].length() > ADDED[added].length()))) {
                    at = found;
                    added = i;
                }
            }
            if (at < 0) {
                encodePlain(text.substring(start), ids);
                break;
            }
            if (at > start) encodePlain(text.substring(start, at), ids);
            ids.add(END_OF_TEXT + added);
            start = at + ADDED[added].length();
        }
        ids.add(END_OF_TEXT);
        ids.add(END_OF_TEXT);
        int[] out = new int[ids.size()];
        for (int i = 0; i < ids.size(); i++) out[i] = ids.get(i);
        return out;
    }

    private void encodePlain(String text, List<Integer> ids) {
        Matcher matcher = PRE_TOKEN.matcher(text);
        while (matcher.find()) {
            String word = matcher.group();
            int[] cached = cache.get(word);
            if (cached == null) {
                cached = bpe(word);
                if (cache.size() < 8192) cache.put(word, cached);
            }
            for (int id : cached) ids.add(id);
        }
    }

    private int[] bpe(String word) {
        byte[] bytes = word.getBytes(StandardCharsets.UTF_8);
        List<String> symbols = new ArrayList<>(bytes.length);
        for (byte b : bytes) symbols.add(String.valueOf(BYTE_TO_CHAR[b & 255]));
        while (symbols.size() > 1) {
            int bestRank = Integer.MAX_VALUE;
            String bestPair = null;
            for (int i = 0; i + 1 < symbols.size(); i++) {
                String pair = symbols.get(i) + "\u0000" + symbols.get(i + 1);
                Integer rank = mergeRanks.get(pair);
                if (rank != null && rank < bestRank) {
                    bestRank = rank;
                    bestPair = pair;
                }
            }
            if (bestPair == null) break;
            int split = bestPair.indexOf('\u0000');
            String first = bestPair.substring(0, split);
            String second = bestPair.substring(split + 1);
            List<String> merged = new ArrayList<>(symbols.size());
            for (int i = 0; i < symbols.size(); i++) {
                if (i + 1 < symbols.size()
                        && symbols.get(i).equals(first)
                        && symbols.get(i + 1).equals(second)) {
                    merged.add(first + second);
                    i++;
                } else {
                    merged.add(symbols.get(i));
                }
            }
            symbols = merged;
        }
        int[] ids = new int[symbols.size()];
        for (int i = 0; i < symbols.size(); i++) {
            Integer id = vocab.get(symbols.get(i));
            if (id == null) throw new IllegalStateException("Unknown voice token: " + symbols.get(i));
            ids[i] = id;
        }
        return ids;
    }

    // --- Minimal readers for the two sections of tokenizer.json we need. ---
    // The file is checksum-pinned before it is ever opened, so these only
    // have to read that one known layout, not arbitrary JSON.

    private void parseVocab(String json) throws IOException {
        int at = json.indexOf("\"vocab\"");
        if (at < 0) throw new IOException("The voice tokenizer has no vocab.");
        at = json.indexOf('{', at);
        if (at < 0) throw new IOException("The voice tokenizer vocab is unreadable.");
        at++;
        while (at < json.length()) {
            at = skip(json, at, " \t\r\n,");
            if (at >= json.length() || json.charAt(at) == '}') return;
            StringBuilder token = new StringBuilder();
            at = readString(json, at, token);
            at = skip(json, at, " \t\r\n:");
            int end = at;
            while (end < json.length() && Character.isDigit(json.charAt(end))) end++;
            if (end == at) throw new IOException("The voice tokenizer vocab is unreadable.");
            vocab.put(token.toString(), Integer.parseInt(json.substring(at, end)));
            at = end;
        }
    }

    private void parseMerges(String json) throws IOException {
        int at = json.indexOf("\"merges\"");
        if (at < 0) throw new IOException("The voice tokenizer has no merges.");
        at = json.indexOf('[', at);
        if (at < 0) throw new IOException("The voice tokenizer merges are unreadable.");
        at++;
        List<String> strings = new ArrayList<>();
        int depth = 1;
        while (at < json.length() && depth > 0) {
            char c = json.charAt(at);
            if (c == '"') {
                StringBuilder value = new StringBuilder();
                at = readString(json, at, value);
                strings.add(value.toString());
            } else {
                if (c == '[') depth++;
                else if (c == ']') depth--;
                at++;
            }
        }
        int rank = 0;
        if (strings.size() % 2 == 0 && strings.size() > 90000) {
            // [["Ġ", "t"], ...] pairs.
            for (int i = 0; i + 1 < strings.size(); i += 2) {
                mergeRanks.put(strings.get(i) + "\u0000" + strings.get(i + 1), rank++);
            }
        } else {
            // ["Ġ t", ...] single strings.
            for (String merge : strings) {
                int split = merge.indexOf(' ');
                if (split > 0) {
                    mergeRanks.put(
                            merge.substring(0, split) + "\u0000" + merge.substring(split + 1),
                            rank++);
                }
            }
        }
    }

    private static int skip(String json, int at, String chars) {
        while (at < json.length() && chars.indexOf(json.charAt(at)) >= 0) at++;
        return at;
    }

    /** Reads a JSON string starting at the opening quote; returns past the close. */
    private static int readString(String json, int at, StringBuilder out) throws IOException {
        if (at >= json.length() || json.charAt(at) != '"') {
            throw new IOException("The voice tokenizer file is unreadable.");
        }
        at++;
        while (at < json.length()) {
            char c = json.charAt(at++);
            if (c == '"') return at;
            if (c != '\\') {
                out.append(c);
                continue;
            }
            if (at >= json.length()) break;
            char escape = json.charAt(at++);
            switch (escape) {
                case 'n': out.append('\n'); break;
                case 't': out.append('\t'); break;
                case 'r': out.append('\r'); break;
                case 'b': out.append('\b'); break;
                case 'f': out.append('\f'); break;
                case 'u':
                    if (at + 4 > json.length()) throw new IOException("Bad unicode escape.");
                    out.append((char) Integer.parseInt(json.substring(at, at + 4), 16));
                    at += 4;
                    break;
                default: out.append(escape); break;
            }
        }
        throw new IOException("The voice tokenizer file is unreadable.");
    }
}
