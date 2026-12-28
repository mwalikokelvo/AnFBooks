# PDF & photo tools — functioning honesty (F17 group B)
Original local slices in outputs/ThingsBook/tools.html + vendor/pdf-photo-tools.js,
linked from the library header ("PDF & photos").
Functions: PDF inspect; split/merge/reorder/rotate by re-rendering pages to images
(selectable text lost — stated in UI; password PDFs refused); images->PDF; text->PDF
(real text); photo import with SHA-256 dedupe, EXIF/file date, search, albums,
favourites, download, delete — IndexedDB on this device only.
Manual / not built, labelled in UI with why: no OCR/signing/forms; no photo cloud
sync/backup or face recognition (no server bundled — move files yourself).
No Stirling/Immich code, assets or wording copied; no network calls.
Tests: work/tests/pdf-photo-tools.cjs (node). Browser click-path + screenshots
verified by the author; pdf.js page-render path needs device proof.
