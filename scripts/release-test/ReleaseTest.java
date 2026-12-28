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
        // Matrix dimension choices can have the same label as the history count.
        String selector = text.matches("[1-4]") ? ".grid-cols-4 > button" : "button";
        String button = "Array.from(document.querySelectorAll('"+selector+"')).find(b=>b.textContent.trim()==='"+text+"' && !b.disabled)";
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

    void fill(String... values) throws Exception {
        for(int i=0;i<values.length;i++) {
            String element = "Array.from(document.querySelectorAll('input')).filter(e=>e.offsetWidth>1)[" + i + "]";
            waitFor(element, "Input " + i, 3);
            js("(e=>{e.focus();Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,"+
                org.json.JSONObject.quote(values[i])+");e.dispatchEvent(new Event('input',{bubbles:true}));})("+element+")");
            Thread.sleep(180);
        }
    }

    void contains(String result) throws Exception {
        waitFor("document.body.innerText.replace(/\\s/g,'').includes("+org.json.JSONObject.quote(result)+")",result,5);
    }

    void press(String key) throws Exception {
        js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'"+key+"'}))");
        Thread.sleep(240);
    }

    void choose(String part) throws Exception {
        String element = "Array.from(document.querySelectorAll('button')).find(b=>b.innerText.includes('"+part+"'))";
        waitFor(element,part,4);
        js(element+".click()");
        Thread.sleep(350);
    }

    void enterField() throws Exception {
        js("document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))");
        Thread.sleep(350);
    }

    void example(String mode) throws Exception {
        switch(mode) {
            case "Complex":
                press("Escape"); type("3+4i"); press("Enter"); tap("Phasor"); contains("53.13"); break;
            case "Base-N":
                choose("HEX"); fill("b1010010"); enterField(); contains("00000052"); break;
            case "Matrix":
                choose("MatA"); tap("2"); tap("2"); fill("1","2","3","4");
                tap("Define"); choose("MatB"); tap("2"); tap("1"); fill("5","6");
                tap("Calc"); fill("MatA × MatB"); enterField(); contains("1739"); break;
            case "Complex Matrix":
                tap("Phasor"); fill("1","0","0","2","3+i","8"); tap("Solve Ax=b");
                contains("x₁3+i"); contains("x₂4"); tap("Phasor Plot"); break;
            case "Vector":
                choose("VctA"); choose("3 Dimensions"); fill("1","0","0");
                tap("Define"); choose("VctB"); choose("3 Dimensions"); fill("0","1","0");
                tap("Calc"); fill("VctA · VctB"); enterField(); contains("VctA·VctB=0");
                fill("VctA × VctB"); enterField(); contains("x0y0z1"); break;
            case "Equation":
                fill("2","3","13","3","-2","0"); tap("Solve System"); contains("x=2"); contains("y=3");
                tap("Polynomial"); fill("2","-7","3"); tap("Solve Roots"); contains("0.5"); break;
            case "Formulas":
                tap("New"); fill("","vdiv","vin,r1,r2","vin*r2/(r1+r2)"); tap("Save");
                contains("vdiv(vin,r1,r2)");
                js("document.querySelector('[title^=\"Insert vdiv\"]').click()");
                Thread.sleep(450); type("12,1000,1000)"); press("Enter"); contains("≈6"); break;
            case "Statistics":
                fill("2","1","4","1","6","1"); tap("Summary"); contains("sx=2"); break;
            case "Distribution":
                tap("Binom PD"); fill("2","3","0.5"); contains("0.375"); break;
            case "Spreadsheet":
                String[] cells = {"2","4","6","=Sum(A1:A3)"};
                for(int i=0;i<4;i++) {
                    js("document.querySelectorAll('tbody tr')["+(i%3)+"].cells["+(i==3?2:1)+"].click()");
                    Thread.sleep(200);
                    fill(cells[i]); enterField();
                }
                waitFor("document.querySelector('tbody tr').cells[2].innerText.trim()==='12'","Spreadsheet sum",4);
                break;
            case "Table":
                fill("x^2","","-1","1","1"); tap("Gen");
                waitFor("Array.from(document.querySelectorAll('tbody tr'),r=>r.cells[2]?.innerText.trim()).join(',')==='1,0,1'","Table samples",4);
                break;
            case "Inequality":
                tap("< 0"); fill("1","0","-4"); contains("-2<x<2"); break;
            case "Ratio":
                fill("2","3","12"); contains("X=8"); break;
            case "Graph":
                fill("sin(x)","cos(x)"); contains("(45,0.70711)"); break;
            case "Math Box":
                tap("Coin Toss"); fill("100"); tap("Toss 1 Coin × 100"); contains("Totalflips:100"); break;
            case "Calculate":
                press("Escape"); type("4701"); press("Enter"); tap("E24"); contains("4.7kΩ"); break;
            default: return;
        }
        report("Example passed "+mode);
    }

    void calculator() throws Exception {
        type("12+30");
        js("window.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter'}))");
        waitFor("document.body.innerText.includes('42')","12+30",5);
        report("12+30 = 42");
        String[] names = {"Complex","Base-N","Matrix","Complex Matrix","Vector","Equation","Formulas",
            "Statistics","Distribution","Spreadsheet","Table","Inequality","Ratio","Graph","Math Box","Calculate"};
        String failures = "";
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
            try { example(mode); }
            catch (AssertionError error) {
                failures += mode + " ";
                report("Example failure "+mode+" "+error+" "+js("document.body.innerText.slice(0,420)"));
            }
        }
        if(!failures.isEmpty()) throw new AssertionError(failures);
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
                    // Let the background atomic move and preference commit finish before stopping the process.
                    Thread.sleep(2000);
                    report("pending="+prefs.getLong("pending",0));
                    if(!prefs.contains("pending"))throw new AssertionError("No update staged");
                    break;
                case "offline":
                    for (int i=0;i<60 && prefs.getLong("active",0)==0;i++) Thread.sleep(250);
                    report("Update state: "+prefs.getAll());
                    report("active="+prefs.getLong("active",0));
                    if(prefs.getLong("active",0)!=Long.parseLong(args.getString("version")))throw new AssertionError("Version mismatch");
                    calculator();
                    break;
                default: photo(test);
            }
            out.putString("stream","PASS "+test);
            finish(Activity.RESULT_OK,out);
        } catch(Throwable t) {
            try { report("Screen: "+js("document.body.innerText.slice(0,420)")); } catch(Exception ignored) {}
            out.putString("stream","FAILED "+t.toString());
            finish(Activity.RESULT_CANCELED,out);
        }
    }
}
