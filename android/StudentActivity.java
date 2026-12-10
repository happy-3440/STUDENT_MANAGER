package app.studentmanager.mobile;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.text.InputType;
import android.webkit.CookieManager;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Collections;

public final class StudentActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int PICK_DOCUMENT = 20;
    private WebView web;
    private ValueCallback<Uri[]> pendingFile;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        FrameLayout frame = new FrameLayout(this);
        frame.setBackgroundColor(0xff0f1420);
        frame.setOnApplyWindowInsetsListener((view, insets) -> {
            view.setPadding(insets.getSystemWindowInsetLeft(), insets.getSystemWindowInsetTop(),
                    insets.getSystemWindowInsetRight(), insets.getSystemWindowInsetBottom());
            return insets.consumeSystemWindowInsets();
        });
        web = new WebView(this);
        web.setBackgroundColor(0xff0f1420);
        frame.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(frame);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setSupportMultipleWindows(false);
        settings.setUseWideViewPort(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                return isLocal(url) ? asset(url.getPath()) : super.shouldInterceptRequest(view, request);
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!request.isForMainFrame()) return !isLocal(url);
                if (isLocal(url)) {
                    if ("/connect".equals(url.getPath())) {
                        chooseServer("ai".equals(url.getQueryParameter("to")) ? "#assistant" : "#code");
                        return true;
                    }
                    return false;
                }
                if ("https".equals(url.getScheme()) || "http".equals(url.getScheme())) openBrowser(url, false);
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (pendingFile != null) pendingFile.onReceiveValue(null);
                pendingFile = callback;
                Intent picker = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                picker.addCategory(Intent.CATEGORY_OPENABLE);
                picker.setType("*/*");
                picker.putExtra(Intent.EXTRA_MIME_TYPES, new String[]{"image/*", "application/pdf"});
                try { startActivityForResult(picker, PICK_DOCUMENT); }
                catch (ActivityNotFoundException error) { pendingFile.onReceiveValue(null); pendingFile = null; }
                return true;
            }
        });
        if (state == null || web.restoreState(state) == null) web.loadUrl(HOME);
    }

    private static boolean isLocal(Uri url) {
        return url != null && "https".equals(url.getScheme()) && HOST.equals(url.getHost()) && url.getPort() == -1;
    }

    private WebResourceResponse asset(String path) {
        if ("/api/services".equals(path)) {
            byte[] json = "{\"github\":false,\"ai\":false,\"githubUser\":null}".getBytes(StandardCharsets.UTF_8);
            return new WebResourceResponse("application/json", "UTF-8", new ByteArrayInputStream(json));
        }
        if ("/".equals(path)) path = "/index.html";
        if (path != null && path.matches("/(?:skill-orbit/)?[a-zA-Z0-9_-]+\\.(?:html|js|css|png|webmanifest)")) {
            String mime = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" :
                    path.endsWith(".html") ? "text/html" : path.endsWith(".png") ? "image/png" : "application/manifest+json";
            try { return new WebResourceResponse(mime, path.endsWith(".png") ? null : "UTF-8", getAssets().open(path.substring(1))); }
            catch (IOException ignored) { /* Return a local 404 for missing assets. */ }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", Collections.emptyMap(), null);
    }

    private void chooseServer(String section) {
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("http://192.168.1.10:4173");
        input.setText(getPreferences(MODE_PRIVATE).getString("server", "https://student-manager-study-studio.freshdandelion3.chatgpt.site"));
        FrameLayout wrapper = new FrameLayout(this);
        int pad = Math.round(22 * getResources().getDisplayMetrics().density);
        wrapper.setPadding(pad, pad / 2, pad, 0);
        wrapper.addView(input);
        AlertDialog dialog = new AlertDialog.Builder(this)
                .setTitle("Open connected workspace")
                .setMessage("Enter the address shown by Start for Android on your computer, or your hosted Student Manager address. The workspace opens in your browser and saves data there.")
                .setView(wrapper).setNegativeButton("Cancel", null).setPositiveButton("Open", null).create();
        dialog.setOnShowListener(ignored -> dialog.getButton(AlertDialog.BUTTON_POSITIVE).setOnClickListener(v -> {
            String text = input.getText().toString().trim();
            if (!text.contains("://")) text = "http://" + text;
            Uri url = Uri.parse(text);
            if (url.getHost() == null || url.getUserInfo() != null || text.contains(" ") ||
                    !("http".equals(url.getScheme()) || "https".equals(url.getScheme()))) {
                input.setError("Enter a valid HTTP or HTTPS address."); return;
            }
            String base = url.buildUpon().path("/").clearQuery().fragment(null).build().toString();
            getPreferences(MODE_PRIVATE).edit().putString("server", base).apply();
            openBrowser(Uri.parse(base + section), true);
            dialog.dismiss();
        }));
        dialog.show();
    }

    private void openBrowser(Uri url, boolean workspace) {
        Intent intent = new Intent(Intent.ACTION_VIEW, url).addCategory(Intent.CATEGORY_BROWSABLE);
        if (workspace) {
            Bundle extras = new Bundle();
            extras.putBinder("android.support.customtabs.extra.SESSION", null);
            intent.putExtras(extras);
        }
        try { startActivity(intent); }
        catch (ActivityNotFoundException error) { Toast.makeText(this, "A browser is needed for this link.", Toast.LENGTH_LONG).show(); }
    }

    @Override protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != PICK_DOCUMENT || pendingFile == null) return;
        Uri uri = result == RESULT_OK && data != null ? data.getData() : null;
        pendingFile.onReceiveValue(uri != null && "content".equals(uri.getScheme()) ? new Uri[]{uri} : null);
        pendingFile = null;
    }

    @Override public void onBackPressed() {
        String url = web.getUrl();
        if (url == null || !isLocal(Uri.parse(url)) || !"/index.html".equals(Uri.parse(url).getPath())) {
            backOrExit(); return;
        }
        web.evaluateJavascript("(function(){if(typeof cur==='undefined')return false;" +
                "if(introActive){document.getElementById('iskip').click();return true}" +
                "if(authOpen){if(typeof fpStage!=='undefined'&&fpStage){closeForgot();return true}return false}" +
                "if(cur!==0||document.querySelector('.scrim:not([hidden])')){goBack();return true}return false})()",
                used -> { if (!"true".equals(used)) backOrExit(); });
    }
    private void backOrExit() {
        if (web.canGoBack()) web.goBack(); else super.onBackPressed();
    }
    @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); web.saveState(state); }
    @Override protected void onDestroy() {
        if (pendingFile != null) pendingFile.onReceiveValue(null);
        web.destroy();
        super.onDestroy();
    }
}
