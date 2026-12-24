package games.chijing.autumn.offline;

import android.app.Activity;
import android.content.Intent;
import android.content.res.AssetFileDescriptor;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.webkit.*;
import java.io.*;
import java.util.*;

public final class DriveActivity extends Activity {
    private static final String ORIGIN = "https://appassets.androidplatform.net";
    private static final String PAGE = ORIGIN + "/index.html";
    private WebView game;

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION |
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_STABLE |
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override public void onCreate(Bundle state) {
        super.onCreate(state);
        immersive();
        game = new WebView(this);
        game.setBackgroundColor(0xff082433);
        game.setKeepScreenOn(true);
        WebSettings settings = game.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setBlockNetworkLoads(false);
        // 页面源 https://appassets... 连 ws:// 明文属混合内容，不放行会被 WebView 拦截。改 wss 后可删下一行。
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        settings.setMediaPlaybackRequiresUserGesture(false);
        game.setWebViewClient(new WebViewClient() {
            @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri url=req.getUrl();
                return !(PAGE.equals(url.toString()) || (ORIGIN.equals(url.getScheme()+"://"+url.getAuthority()) && "/realism/index.html".equals(url.getPath())));
            }
            @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                return local(req);
            }
            @Override public void onPageFinished(WebView view, String url) {
                if (!PAGE.equals(url)) return;
                // The offline app shares scores as text. Its internal URL cannot be used by friends.
                view.evaluateJavascript("Object.defineProperty(navigator,'share',{configurable:true,value:async d=>{prompt('chijing-score',d.text)}})",null);
            }
        });
        game.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onJsPrompt(WebView view,String url,String message,String value,JsPromptResult result) {
                if (!PAGE.equals(url) || !"chijing-score".equals(message)) return false;
                result.confirm("");
                if (value != null && value.length() <= 160) {
                    Intent send = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,value);
                    startActivity(Intent.createChooser(send,"分享驰境"));
                }
                return true;
            }
        });
        setContentView(game);
        game.loadUrl(PAGE);
    }

    private WebResourceResponse missing() {
        return new WebResourceResponse("text/plain","UTF-8",404,"Not Found",null,new ByteArrayInputStream(new byte[0]));
    }
    private WebResourceResponse local(WebResourceRequest req) {
        Uri url=req.getUrl();
        if ("sg-sgp12.altare.global".equals(url.getAuthority())) return null; // 联机服放行，其余维持离线拦截
        if (!"GET".equals(req.getMethod()) || !"https".equals(url.getScheme()) ||
            !"appassets.androidplatform.net".equals(url.getAuthority())) return missing();
        String path=url.getPath();
        if (path==null || !path.matches("/(?:vehicle/(?:(?:f8|svj|p1|gt3|chiron|apollo)[0-3][.]bin|models[.]js|(?:brdf|surface)[.]png)|textures/(?:fuji|asphalt_col|asphalt_nrm|asphalt_rough|concrete_col)[.]jpg|engines/[a-z0-9_]+[.]wav|(?:patterns|covers)/[A-Za-z0-9_-]+[.]png|[A-Za-z0-9_-]+[.](?:html|bytes|js|mp3|webp|png)|realism/(?:svj/|p1/)?(?:textures/)?[A-Za-z0-9._-]+[.](?:html|js|gltf|bin|png|jpeg|txt)|realism/cache/(?:f8|svj|p1)(?:Side)?(?:Mask)?[.]webp)")) return missing();
        String file=path.substring(1);
        try {
            if (file.endsWith(".mp3")) return track(file,req.getRequestHeaders());
            String mime=file.endsWith(".wav")?"audio/wav":file.endsWith(".png")?"image/png":(file.endsWith(".jpeg")||file.endsWith(".jpg"))?"image/jpeg":file.endsWith(".gltf")?"model/gltf+json":file.endsWith(".js")?"application/javascript":file.endsWith(".html")?"text/html":
                        file.endsWith(".webp")?"image/webp":"application/octet-stream";
            return new WebResourceResponse(mime,mime.contains("javascript")||mime.equals("text/html")?"UTF-8":null,
                                           getAssets().open(file));
        } catch (IOException | NumberFormatException e) {return missing();}
    }
    private WebResourceResponse track(String file,Map<String,String> headers) throws IOException {
        long length;
        try (AssetFileDescriptor fd=getAssets().openFd(file)) {length=fd.getLength();}
        long start=0, end=length-1;
        String range=null;
        for (String key:headers.keySet()) if ("Range".equalsIgnoreCase(key)) range=headers.get(key);
        boolean partial=range!=null && range.matches("bytes=[0-9]+-[0-9]*");
        Map<String,String> meta=new HashMap<>();
        meta.put("Accept-Ranges","bytes");
        if (partial) {
            int dash=range.indexOf('-');
            start=Long.parseLong(range.substring(6,dash));
            if (dash+1<range.length()) end=Math.min(end,Long.parseLong(range.substring(dash+1)));
            if (end<start) return missing();
            meta.put("Content-Range","bytes "+start+"-"+end+"/"+length);
        }
        int count=(int)(end-start+1);
        meta.put("Content-Length",Integer.toString(count));
        byte[] data=new byte[count];
        try (DataInputStream in=new DataInputStream(getAssets().open(file))) {
            if (in.skipBytes((int)start)!=start) return missing();
            in.readFully(data);
        }
        return new WebResourceResponse("audio/mpeg",null,partial?206:200,partial?"Partial Content":"OK",meta,new ByteArrayInputStream(data));
    }
    @Override public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if(focused) immersive();
    }
    @Override protected void onPause() {
        game.evaluateJavascript("if(document.body.classList.contains('running'))document.getElementById('pause').click()",null);
        game.onPause();
        super.onPause();
    }
    @Override protected void onResume() {super.onResume();game.onResume();immersive();}
    @Override public void onBackPressed() {
        game.evaluateJavascript("(function(){if(document.getElementById('realismOverlay')&&!document.getElementById('realismOverlay').hidden){document.getElementById('realismBack').click();return true}if(!document.getElementById('deck').hidden){document.getElementById('deckClose').click();return true}if(document.querySelector('dialog[open]')){document.querySelector('dialog[open]').close();return true}if(document.body.classList.contains('running')){document.getElementById('pause').click();return true}return false})()",
            new ValueCallback<String>(){public void onReceiveValue(String v){if("false".equals(v))moveTaskToBack(true);}});
    }
    @Override protected void onDestroy() {
        ((android.view.ViewGroup)game.getParent()).removeView(game);
        game.destroy();
        super.onDestroy();
    }
}
