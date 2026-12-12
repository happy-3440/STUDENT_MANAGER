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
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.Reader;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Map;

public final class StudentActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final String ONLINE = "https://student-manager-web-m6wy.onrender.com";
    private static final int PICK_DOCUMENT = 20;
    private static final Map<String,String> LOCAL_HEADERS = Collections.singletonMap("Cache-Control", "no-store");
    private WebView web;
    private ValueCallback<Uri[]> pendingFile;

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        if (android.os.Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    android.window.OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::returnHome);
        }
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
        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web, false);
        web.setWebViewClient(new WebViewClient() {
            @Override public void onPageFinished(WebView view, String address) {
                CookieManager.getInstance().flush();
                if ((ONLINE + "/?mobile_signed_in=1").equals(address))
                    getPreferences(MODE_PRIVATE).edit().remove("google_nonce").apply();
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                return isLocal(url) ? asset(url.getPath()) : null;
            }
            @Override public void onReceivedError(WebView view, WebResourceRequest request, android.webkit.WebResourceError error) {
                if (request.isForMainFrame() && request.getUrl().toString().equals(ONLINE + "/"))
                    openDocument(view, Uri.parse(HOME), "index.html");
            }
            @SuppressWarnings("deprecation")
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, String address) {
                Uri url = Uri.parse(address);
                return isLocal(url) ? asset(url.getPath()) : null;
            }
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (!request.isForMainFrame()) return !isLocal(url);
                return navigate(view, url);
            }
            @SuppressWarnings("deprecation")
            @Override public boolean shouldOverrideUrlLoading(WebView view, String address) {
                return navigate(view, Uri.parse(address));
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
        if (state == null || web.restoreState(state) == null) web.loadUrl(ONLINE + "/");
    }

    @Override protected void onResume() {
        super.onResume();
        String nonce = getPreferences(MODE_PRIVATE).getString("google_nonce",null);
        if (nonce != null && web != null) web.loadUrl(ONLINE + "/auth/mobile/claim?nonce=" + Uri.encode(nonce));
    }
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
    }

    private static boolean isLocal(Uri url) {
        return url != null && "https".equals(url.getScheme()) && HOST.equals(url.getHost()) && url.getPort() == -1;
    }

    private boolean navigate(WebView view, Uri url) {
        if (ONLINE.equals(url.buildUpon().path("").clearQuery().fragment(null).build().toString()) && "/auth/google".equals(url.getPath())) {
            String nonce = java.util.UUID.randomUUID().toString();
            getPreferences(MODE_PRIVATE).edit().putString("google_nonce",nonce).apply();
            openBrowser(Uri.parse(ONLINE + "/auth/google?mobile=" + nonce),true);
            return true;
        }
        if (ONLINE.equals(url.buildUpon().path("").clearQuery().fragment(null).build().toString())) return false;
        if (!isLocal(url)) {
            if ("https".equals(url.getScheme()) || "http".equals(url.getScheme())) openBrowser(url, false);
            return true;
        }
        String path = url.getPath();
        if ("/connect".equals(path)) {
            chooseServer("ai".equals(url.getQueryParameter("to")) ? "#assistant" : "#code");
            return true;
        }
        if (!"/index.html".equals(path) && !"/skill-orbit/journey.html".equals(path)
                && !"/skill-orbit/index.html".equals(path)) return false;
        // Keep ordinary anchors inside the current page in the same document.
        if (url.getFragment() != null && view.getUrl() != null
                && url.buildUpon().fragment(null).build().equals(Uri.parse(view.getUrl()).buildUpon().fragment(null).build())) return false;
        openDocument(view, url, path.substring(1));
        return true;
    }

    private void openDocument(WebView view, Uri url, String name) {
        // Directly supply the APK's HTML. Keep the HTTPS base and history URL so
        // relative assets, return links and existing localStorage still work.
        try (Reader input = new InputStreamReader(openAsset(name), StandardCharsets.UTF_8)) {
            StringBuilder html = new StringBuilder();
            char[] buffer = new char[8192];
            int count;
            while ((count = input.read(buffer)) != -1) html.append(buffer, 0, count);
            String address = url.toString();
            view.loadDataWithBaseURL(address, html.toString(), "text/html", "UTF-8", address);
        } catch (IOException error) {
            Toast.makeText(this, "This installation is missing " + name + ". Please install the latest update.", Toast.LENGTH_LONG).show();
        }
    }

    private InputStream openAsset(String name) throws IOException {
        // The public URLs stay nested so old links and the React entry points work.
        String prefix = "skill-orbit/";
        return getAssets().open(name.startsWith(prefix) ? "orbit-" + name.substring(prefix.length()) : name);
    }

    private WebResourceResponse asset(String path) {
        if ("/api/services".equals(path)) {
            byte[] json = "{\"github\":false,\"ai\":false,\"githubUser\":null}".getBytes(StandardCharsets.UTF_8);
            return new WebResourceResponse("application/json", "UTF-8", 200, "OK", LOCAL_HEADERS, new ByteArrayInputStream(json));
        }
        if ("/".equals(path)) path = "/index.html";
        if (path != null && path.matches("/(?:skill-orbit/)?[a-zA-Z0-9_-]+\\.(?:html|js|css|png|webmanifest)")) {
            String mime = path.endsWith(".js") ? "text/javascript" : path.endsWith(".css") ? "text/css" :
                    path.endsWith(".html") ? "text/html" : path.endsWith(".png") ? "image/png" : "application/manifest+json";
            try {
                InputStream input = openAsset(path.substring(1));
                return new WebResourceResponse(mime, path.endsWith(".png") ? null : "UTF-8", 200, "OK", LOCAL_HEADERS, input);
            }
            catch (IOException ignored) { /* Return a local 404 for missing assets. */ }
        }
        return new WebResourceResponse("text/plain", "UTF-8", 404, "Not Found", LOCAL_HEADERS,
                new ByteArrayInputStream("Missing local asset".getBytes(StandardCharsets.UTF_8)));
    }

    private void chooseServer(String section) {
        EditText input = new EditText(this);
        input.setSingleLine(true);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("http://192.168.1.10:4173");
        String savedServer = getPreferences(MODE_PRIVATE).getString("server", "https://student-manager-web-m6wy.onrender.com");
        input.setText("https://student-manager-study-studio.freshdandelion3.chatgpt.site/".equals(savedServer) || "https://student-manager-study-studio.freshdandelion3.chatgpt.site".equals(savedServer) ? "https://student-manager-web-m6wy.onrender.com" : savedServer);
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

    @Override public void onBackPressed() { returnHome(); }

    private void returnHome() {
        if (web == null) return;
        String url = web.getUrl();
        if (url == null) { web.loadUrl(ONLINE + "/"); return; }
        Uri page = Uri.parse(url);
        boolean online = ONLINE.equals(page.buildUpon().path("").clearQuery().fragment(null).build().toString());
        if (!online && !isLocal(page)) { web.loadUrl(ONLINE + "/"); return; }
        String path = page.getPath();
        if (!"/".equals(path) && !"/index.html".equals(path)) {
            web.loadUrl(online ? ONLINE + "/" : "https://" + HOST + "/index.html");
            return;
        }
        web.evaluateJavascript("(function(){if(typeof go!=='function'||typeof cur==='undefined')return;" +
                "if(introActive){document.getElementById('iskip').click();return}" +
                "if(authOpen)return;" +
                "if(document.querySelector('.scrim:not([hidden])')){goBack();return}" +
                "document.activeElement?.blur();stack.length=0;go(0,true);})()",null);
    }
    @Override protected void onSaveInstanceState(Bundle state) { super.onSaveInstanceState(state); web.saveState(state); }
    @Override protected void onPause() { CookieManager.getInstance().flush(); super.onPause(); }
    @Override protected void onDestroy() {
        if (pendingFile != null) pendingFile.onReceiveValue(null);
        web.destroy();
        super.onDestroy();
    }
}
