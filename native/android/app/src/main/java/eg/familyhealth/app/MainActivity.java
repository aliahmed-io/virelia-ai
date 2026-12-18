package eg.familyhealth.app;

import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.os.Environment;
import android.widget.FrameLayout;
import android.webkit.CookieManager;
import android.webkit.MimeTypeMap;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.ComponentActivity;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

public class MainActivity extends ComponentActivity {
    private static final Pattern ENCODED_FILENAME = Pattern.compile(";\\s*filename\\*=UTF-8''([^;]+)",
        Pattern.CASE_INSENSITIVE);
    private final Uri server = Uri.parse(BuildConfig.SERVER_URL);
    private WebView view;
    private ValueCallback<Uri[]> fileCallback;
    private final ActivityResultLauncher<Intent> filePicker = registerForActivityResult(
        new ActivityResultContracts.StartActivityForResult(),
        result -> {
            if (fileCallback == null) return;
            ValueCallback<Uri[]> callback = fileCallback;
            fileCallback = null;
            callback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result.getResultCode(), result.getData()));
        });

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(false);
        view = new WebView(this);
        view.getSettings().setJavaScriptEnabled(true);
        view.getSettings().setDomStorageEnabled(true);
        view.getSettings().setAllowFileAccess(false);
        view.getSettings().setAllowContentAccess(false);
        view.getSettings().setMixedContentMode(android.webkit.WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        FrameLayout root = new FrameLayout(this);
        root.addView(view, new FrameLayout.LayoutParams(
            FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
        ViewCompat.setOnApplyWindowInsetsListener(root, (content, insets) -> {
            androidx.core.graphics.Insets safe = insets.getInsets(WindowInsetsCompat.Type.systemBars()
                | WindowInsetsCompat.Type.displayCutout() | WindowInsetsCompat.Type.ime());
            content.setPadding(safe.left, safe.top, safe.right, safe.bottom);
            return WindowInsetsCompat.CONSUMED;
        });
        setContentView(root);
        ViewCompat.requestApplyInsets(root);
        OnBackPressedCallback back = new OnBackPressedCallback(false) {
            @Override public void handleOnBackPressed() {
                view.goBack();
            }
        };
        getOnBackPressedDispatcher().addCallback(this, back);

        view.setWebViewClient(new WebViewClient() {
            @Override
            public void doUpdateVisitedHistory(WebView webView, String url, boolean reload) {
                back.setEnabled(webView.canGoBack());
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView webView, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (isAppUrl(url)) return false;
                if (request.isForMainFrame() && request.hasGesture()) openExternal(url);
                return true;
            }

            @Override
            public void onReceivedError(WebView webView, WebResourceRequest request, WebResourceError error) {
                if (request.isForMainFrame() && !isFinishing()) {
                    new AlertDialog.Builder(MainActivity.this)
                        .setMessage("تعذر الاتصال بخادم صحة الأسرة. Could not connect to Family Health.")
                        .setPositiveButton("إعادة المحاولة / Retry", (dialog, button) -> {
                            Uri failed = request.getUrl();
                            view.loadUrl((isAppUrl(failed) ? failed : server).toString());
                        })
                        .setNegativeButton(android.R.string.cancel, null)
                        .show();
                }
            }
        });

        view.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (webView.getUrl() == null || !isAppUrl(Uri.parse(webView.getUrl()))) return false;
                if (fileCallback != null) fileCallback.onReceiveValue(null);
                fileCallback = callback;
                try {
                    filePicker.launch(params.createIntent());
                } catch (ActivityNotFoundException error) {
                    fileCallback = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }
        });
        view.setDownloadListener((url, agent, disposition, mimeType, size) -> {
            Uri target = Uri.parse(url);
            String path = target.getPath();
            if (!isAppUrl(target) || path == null || !path.startsWith("/api/patient-documents/")) return;
            String cookie = CookieManager.getInstance().getCookie(url);
            if (cookie == null) return;

            String filename = documentDownloadName(url, disposition, mimeType);
            String extension = filename.substring(filename.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
            String fileType = MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension);
            DownloadManager.Request request = new DownloadManager.Request(target)
                .addRequestHeader("Cookie", cookie)
                .setMimeType(fileType == null ? "application/octet-stream" : fileType)
                .setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE)
                .setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS,
                    System.currentTimeMillis() + "-" + filename);
            new AlertDialog.Builder(this)
                .setTitle(R.string.save_document)
                .setMessage(R.string.public_download_notice)
                .setNegativeButton(android.R.string.cancel, null)
                .setPositiveButton(R.string.save_document, (dialog, which) -> {
                    try {
                        getSystemService(DownloadManager.class).enqueue(request);
                    } catch (IllegalArgumentException | SecurityException error) {
                        new AlertDialog.Builder(this)
                            .setMessage(R.string.download_failed)
                            .setPositiveButton(android.R.string.ok, null)
                            .show();
                    }
                }).show();
        });
        if (saved == null || view.restoreState(saved) == null) view.loadUrl(server.toString());
        back.setEnabled(view.canGoBack());
    }

    private static String documentDownloadName(String url, String disposition, String mimeType) {
        Matcher encoded = ENCODED_FILENAME.matcher(disposition == null ? "" : disposition);
        String name = encoded.find() ? Uri.decode(encoded.group(1)) : URLUtil.guessFileName(url, disposition, mimeType);
        return name.replaceAll("[^\\p{L}\\p{N} ._-]", "_");
    }

    private boolean isAppUrl(Uri url) {
        int port = url.getPort() == -1 ? 443 : url.getPort();
        int serverPort = server.getPort() == -1 ? 443 : server.getPort();
        return "https".equals(url.getScheme()) && server.getHost().equalsIgnoreCase(url.getHost())
            && port == serverPort && url.getUserInfo() == null;
    }

    private void openExternal(Uri url) {
        String host = url.getHost();
        boolean allowedSite = "https".equals(url.getScheme())
            && ("wa.me".equalsIgnoreCase(host) || "play.google.com".equalsIgnoreCase(host) ||
                "apps.apple.com".equalsIgnoreCase(host))
            && url.getUserInfo() == null && (url.getPort() == -1 || url.getPort() == 443);
        boolean dial = "tel".equals(url.getScheme()) && url.getSchemeSpecificPart().matches("\\+?[0-9]+");
        if (!allowedSite && !dial) return;
        try {
            startActivity(new Intent(dial ? Intent.ACTION_DIAL : Intent.ACTION_VIEW, url));
        } catch (ActivityNotFoundException ignored) {}
    }

    @Override
    protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        view.saveState(state);
    }

    @Override
    protected void onDestroy() {
        if (fileCallback != null) fileCallback.onReceiveValue(null);
        fileCallback = null;
        view.destroy();
        super.onDestroy();
    }
}
