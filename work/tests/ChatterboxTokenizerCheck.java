package com.thingsbook.library;

import java.io.File;
import java.util.Arrays;

/**
 * Desktop-JVM check for the Android Chatterbox tokenizer: encodes sample
 * sentences with the pinned tokenizer.json (path is the only argument) and
 * compares against the ids the reference tokenizer produces for the same
 * text. Run by the android-compile CI job; work/tests/chatterbox-pack-voices.cjs
 * also runs it when a JDK and the tokenizer file are available locally.
 */
public final class ChatterboxTokenizerCheck {
    public static void main(String[] args) throws Exception {
        ChatterboxTokenizer tokenizer = new ChatterboxTokenizer(new File(args[0]));
        check(tokenizer,
                "The old lighthouse keeper opened the heavy door and listened to the rain.",
                new int[] {464, 1468, 46371, 28356, 4721, 262, 4334, 3420, 290, 16399, 284,
                    262, 6290, 13, 50256, 50256});
        check(tokenizer,
                "Hello, world! It's 3:30 \u2014 caf\u00e9\u2026 na\u00efve [laugh] don't stop.",
                new int[] {15496, 11, 995, 0, 632, 338, 513, 25, 1270, 851, 40304, 1399, 41492,
                    220, 50275, 836, 470, 2245, 13, 50256, 50256});
        check(tokenizer,
                "Chapter One. 12345 numbers and UPPER lower.",
                new int[] {14126, 1881, 13, 17031, 2231, 3146, 290, 471, 10246, 1137, 2793, 13,
                    50256, 50256});
        System.out.println("PASS Chatterbox tokenizer ids match the reference tokenizer");
    }

    private static void check(ChatterboxTokenizer tokenizer, String text, int[] expected) {
        int[] actual = tokenizer.encode(text);
        if (!Arrays.equals(actual, expected)) {
            throw new AssertionError(
                    "Tokenizer mismatch for \"" + text + "\": got " + Arrays.toString(actual)
                            + ", expected " + Arrays.toString(expected));
        }
    }
}
