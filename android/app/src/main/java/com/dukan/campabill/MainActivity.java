package com.dukan.campabill;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.util.Base64;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import androidx.core.content.FileProvider;
import com.getcapacitor.BridgeActivity;
import java.io.File;
import java.io.FileOutputStream;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().addJavascriptInterface(new NativeBridge(), "AndroidNative");
        }
    }

    private File writePdfToCache(String filename, String base64Pdf) throws Exception {
        String safeName = filename.replaceAll("[^a-zA-Z0-9._-]", "_");
        if (!safeName.endsWith(".pdf")) {
            safeName = safeName + ".pdf";
        }
        String cleanBase64 = base64Pdf;
        int commaIdx = cleanBase64.indexOf(',');
        if (commaIdx >= 0) {
            cleanBase64 = cleanBase64.substring(commaIdx + 1);
        }
        byte[] pdfBytes = Base64.decode(cleanBase64, Base64.DEFAULT);
        File file = new File(getCacheDir(), safeName);
        try (FileOutputStream fos = new FileOutputStream(file)) {
            fos.write(pdfBytes);
            fos.flush();
        }
        return file;
    }

    private boolean isPackageInstalled(String packageName) {
        try {
            getPackageManager().getPackageInfo(packageName, 0);
            return true;
        } catch (PackageManager.NameNotFoundException e) {
            return false;
        }
    }

    public class NativeBridge {

        @JavascriptInterface
        public boolean sharePdfToWhatsApp(String filename, String base64Pdf, String phoneDigits, String caption) {
            try {
                File pdfFile = writePdfToCache(filename, base64Pdf);
                Uri uri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    pdfFile
                );

                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("application/pdf");
                intent.putExtra(Intent.EXTRA_STREAM, uri);
                if (caption != null && !caption.isEmpty()) {
                    intent.putExtra(Intent.EXTRA_TEXT, caption);
                }
                if (phoneDigits != null && !phoneDigits.isEmpty()) {
                    intent.putExtra("jid", phoneDigits + "@s.whatsapp.net");
                }
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);

                if (isPackageInstalled("com.whatsapp")) {
                    intent.setPackage("com.whatsapp");
                    startActivity(intent);
                    return true;
                }
                if (isPackageInstalled("com.whatsapp.w4b")) {
                    intent.setPackage("com.whatsapp.w4b");
                    startActivity(intent);
                    return true;
                }

                startActivity(Intent.createChooser(intent, "Send Bill PDF on WhatsApp"));
                return true;
            } catch (Exception e) {
                e.printStackTrace();
                return false;
            }
        }

        @JavascriptInterface
        public boolean shareOrDownloadPdf(String filename, String base64Pdf) {
            try {
                File pdfFile = writePdfToCache(filename, base64Pdf);
                Uri uri = FileProvider.getUriForFile(
                    MainActivity.this,
                    getPackageName() + ".fileprovider",
                    pdfFile
                );

                Intent intent = new Intent(Intent.ACTION_SEND);
                intent.setType("application/pdf");
                intent.putExtra(Intent.EXTRA_STREAM, uri);
                intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                startActivity(Intent.createChooser(intent, "Save / Share Bill PDF"));
                return true;
            } catch (Exception e) {
                e.printStackTrace();
                return false;
            }
        }

        @JavascriptInterface
        public void printCurrentPage(String jobTitle) {
            runOnUiThread(() -> {
                if (getBridge() == null || getBridge().getWebView() == null) return;
                WebView webView = getBridge().getWebView();
                PrintManager printManager = (PrintManager) getSystemService(Context.PRINT_SERVICE);
                if (printManager != null) {
                    String title = (jobTitle != null && !jobTitle.isEmpty()) ? jobTitle : "Dukan-Bill";
                    printManager.print(
                        title,
                        webView.createPrintDocumentAdapter(title),
                        new PrintAttributes.Builder().build()
                    );
                }
            });
        }
    }
}
