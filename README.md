# LCS Stock

Mobile product catalogue for Sinhala and English item names, barcode scanning, photos, sales prices and optional profit per unit in LKR.

Serve this directory at an HTTPS origin with no build step. On iPhone, open in Safari, choose Share → Add to Home Screen, and launch from the new icon before entering stock. Allow camera access for scanning or enter the number manually.

Items and photos stay in IndexedDB on the current device and origin. Export a private HTML file with Backup before changing devices or domains. Restore skips existing IDs and barcodes. Keep backups out of this repository.

Barcode decoder: ZXing JS 0.21.3 (see ZXing-LICENSE.txt).
