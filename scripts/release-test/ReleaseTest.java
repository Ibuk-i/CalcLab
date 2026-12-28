package com.arko.calclab.check;

import android.app.*;
import android.content.*;
import android.os.*;
import android.view.*;
import android.webkit.WebView;
import java.util.concurrent.*;

public class ReleaseTest extends Instrumentation {
    WebView view;
    Bundle args;

    public void onCreate(Bundle bundle) { args = bundle; start(); }

    WebView find(View v) {
        if (v instanceof WebView) return (WebView)v;
        if (v instanceof ViewGroup) {
            ViewGroup group = (ViewGroup)v;
            for (int i=0; i<group.getChildCount(); i++) {
                WebView result = find(group.getChildAt(i));
                if (result != null) return result;
            }
        }
        return null;
    }

    String js(String script) throws Exception {
        CompletableFuture<String> result = new CompletableFuture<>();
        runOnMainSync(() -> view.evaluateJavascript(script, result::complete));
        return result.get(10, TimeUnit.SECONDS);
    }

    void waitFor(String condition, String label, int seconds) throws Exception {
        for (int i=0; i<seconds*4; i++) {
            if ("true".equals(js("!!(" + condition + ")"))) return;
            Thread.sleep(250);
        }
        throw new AssertionError(label);
    }

    void report(String message) {
        Bundle result = new Bundle();
        result.putString("stream",message+"\n");
        sendStatus(1,result);
    }

    void tap(String text) throws Exception {
        String button = "Array.from(document.querySelectorAll('button')).find(b=>b.textContent.trim()==='"+text+"' && !b.disabled)";
        waitFor(button,text,12);
        js(button+".click()");
        Thread.sleep(400);
    }

    void type(String expression) throws Exception {
        for (char c : expression.toCharArray()) {
            js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'"+c+"'}))");
            Thread.sleep(90);
        }
    }

    void calculator() throws Exception {
        type("12+30");
        js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))");
        waitFor("document.body.innerText.includes('42')","12+30",5);
        report("12+30 = 42");
        String[] names = {"Complex","Base-N","Matrix","Complex Matrix","Vector","Equation","Formulas",
            "Statistics","Distribution","Spreadsheet","Table","Inequality","Ratio","Graph","Math Box","Calculate"};
        for (String mode : names) {
            js("Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('MENU')).click()");
            String tile = "Array.from(document.querySelectorAll('button span')).find(b=>b.textContent==='"+mode+"' && b.closest('button').querySelector('span.absolute'))";
            waitFor(tile,"Menu "+mode,5);
            js(tile+".click()");
            Thread.sleep(350);
            tap("Manual");
            waitFor("document.querySelector('dialog[open] [aria-expanded=true]')?.textContent.includes('"+mode+"')","Manual "+mode,4);
            js("document.querySelector('dialog[open]').close()");
            Thread.sleep(250);
            report("Opened "+mode);
        }
    }

    void photo(String which) throws Exception {
        // Offline fixture only. No credential or photo is transmitted.
        js("localStorage.setItem('calclab_gemini_api_key',crypto.randomUUID())");
        js("document.querySelector('[aria-label=\"Scan or upload math\"]').click()");
        if (which.equals("camera")) {
            tap("Camera");
            report("Waiting for camera permission");
            waitFor("document.querySelector('video')?.videoWidth","No video",40);
            tap("Capture");
            waitFor("document.querySelector('img[alt=\"Review captured math\"]')?.naturalWidth","Capture",6);
            tap("Retake");
            waitFor("document.querySelector('video')?.videoWidth","Retake",10);
            tap("Cancel");
            report("Capture and retake passed");
        } else {
            waitFor("document.querySelector('input[type=file]')","Upload option",5);
            String xy = js("(()=>{const el=[...document.querySelectorAll('label')].find(b=>b.textContent.trim()==='Upload');el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,devicePixelRatio]})()");
            org.json.JSONArray a = new org.json.JSONArray(xy);
            int[] offset = new int[2];
            runOnMainSync(()->view.getLocationOnScreen(offset));
            float x=(float)(a.getDouble(0)*a.getDouble(2)+offset[0]);
            float y=(float)(a.getDouble(1)*a.getDouble(2)+offset[1]);
            long now=SystemClock.uptimeMillis();
            for (int action : new int[]{0,1}) {
                MotionEvent ev=MotionEvent.obtain(now,SystemClock.uptimeMillis(),action,x,y,0);
                ev.setSource(InputDevice.SOURCE_TOUCHSCREEN);
                sendPointerSync(ev);
                ev.recycle();
            }
            report("Waiting for Android picker");
            waitFor("document.querySelector('img[alt=\"Math photo preview\"]')?.naturalWidth","Gallery preview",60);
            tap("Rotate left");
            tap("Rotate right");
            tap("Discard");
            report("Gallery preview, rotate and discard passed");
        }
        js("localStorage.removeItem('calclab_gemini_api_key')");
    }

    public void onStart() {
        Bundle out = new Bundle();
        try {
            Context context = getTargetContext();
            Intent intent=context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
            Activity activity=startActivitySync(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
            runOnMainSync(()->view=find(activity.getWindow().getDecorView()));
            waitFor("document.querySelector('#root .cl-app-shell button')","Release failed to render",25);
            SharedPreferences prefs=context.getSharedPreferences("calculator-v1",0);
            String test=args.getString("test");
            switch(test) {
                case "stage":
                    for(int i=0;i<45 && !prefs.contains("pending");i++) Thread.sleep(1000);
                    report("pending="+prefs.getLong("pending",0));
                    if(!prefs.contains("pending"))throw new AssertionError("No update staged");
                    break;
                case "offline":
                    Thread.sleep(2000);
                    report("active="+prefs.getLong("active",0));
                    if(prefs.getLong("active",0)!=Long.parseLong(args.getString("version")))throw new AssertionError("Version mismatch");
                    calculator();
                    break;
                default: photo(test);
            }
            out.putString("stream","PASS "+test);
            finish(Activity.RESULT_OK,out);
        } catch(Throwable t) {
            out.putString("stream","FAILED "+t.toString());
            finish(Activity.RESULT_CANCELED,out);
        }
    }
}
