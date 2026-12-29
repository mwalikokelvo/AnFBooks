package com.thingsbook.library;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import java.io.File;
import java.io.FileNotFoundException;

/**
 * Serves exactly one thing: the SHA-256-verified update APK in
 * filesDir/updates, read-only, to Android's own installer screen. No other
 * path, name or mode is ever served.
 */
public class UpdateFileProvider extends ContentProvider {
  static final String AUTHORITY = "com.thingsbook.library.updatefiles";

  static Uri uriFor(File apk) {
    return new Uri.Builder().scheme("content").authority(AUTHORITY)
        .appendPath(apk.getName()).build();
  }
  private File apk(Uri uri) {
    String name = uri.getLastPathSegment();
    if (name == null || !name.matches("AnF-Books-Android-[0-9]+\\.[0-9]+\\.[0-9]+\\.apk")) return null;
    File dir = new File(getContext().getFilesDir(), "updates");
    File file = new File(dir, name);
    return file.getParentFile().equals(dir) ? file : null;
  }
  @Override public boolean onCreate() { return true; }
  @Override public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
    File file = apk(uri);
    if (file == null || !"r".equals(mode) || !file.isFile()) throw new FileNotFoundException();
    return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
  }
  @Override public String getType(Uri uri) {
    return apk(uri) == null ? null : "application/vnd.android.package-archive";
  }
  @Override public Cursor query(Uri uri, String[] p, String s, String[] a, String o) { return null; }
  @Override public Uri insert(Uri uri, ContentValues values) { return null; }
  @Override public int delete(Uri uri, String s, String[] a) { return 0; }
  @Override public int update(Uri uri, ContentValues v, String s, String[] a) { return 0; }
}
