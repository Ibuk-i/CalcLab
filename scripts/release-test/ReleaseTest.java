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

    boolean live() {
        return "setup".equals(args.getString("test")) || "true".equals(args.getString("live"));
    }

    void setup() throws Exception {
        // Never pass keys as instrumentation arguments or print WebView content during live tests.
        try (java.io.InputStream input = new ParcelFileDescriptor.AutoCloseInputStream(
                getUiAutomation().executeShellCommand("cat /data/local/tmp/calclab-test-key"))) {
            String key = new java.io.BufferedReader(new java.io.InputStreamReader(input)).readLine();
            if (key == null || key.trim().isEmpty()) throw new AssertionError("Missing test credential");
            js("document.querySelector('[aria-label=\"AI settings\"]').click()");
            waitFor("document.querySelector('#gemini-key')","Key field",5);
            js("(e=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(e,"+
                org.json.JSONObject.quote(key.trim())+");e.dispatchEvent(new Event('input',{bubbles:true}));})(document.querySelector('#gemini-key'))");
            Thread.sleep(250);
            tap("Save & Test");
            waitFor("document.querySelector('dialog[open] [role=status]')?.innerText.includes('Connected')","Gemini connection",40);
            js("document.querySelector('[aria-label=\"Close AI settings\"]').click()");
            Thread.sleep(1000);
        }
    }

    void mode(String name) throws Exception {
        choose("MENU");
        String tile="Array.from(document.querySelectorAll('button span')).find(b=>b.textContent==='"+name+"' && b.closest('button').querySelector('span.absolute'))";
        waitFor(tile,name,5);
        js(tile+".click()");
        Thread.sleep(400);
    }

    void liveFeature(String test) throws Exception {
        switch(test) {
            case "formula":
                mode("Formulas");
                fill("Area of rectangle using only width and height");
                tap("Find");
                waitFor("document.querySelectorAll('input[placeholder=\"Value or expression\"]').length===2","Rectangle variables",40);
                fill("Area of rectangle using only width and height","4","5");
                waitFor("document.querySelector('output')?.textContent.trim()==='20'","Area 20",5);
                tap("Save Formula"); contains("Savedas"); tap("Use Result"); press("Enter"); contains("20");
                return;
            case "fix":
                type("2+2)"); press("Enter"); tap("Fix");
                waitFor("!Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Fix')","Fix",40);
                press("Enter"); contains("≈4"); return;
            case "exact":
                type("pi^2"); press("Enter"); tap("Exact");
                waitFor("document.querySelector('[aria-label=\"Exact form\"] .katex')","Verified exact form",40);
                return;
            case "phasor":
                mode("Complex"); example("Complex"); tap("Explain");
                waitFor("document.body.innerText.includes('Hide summary')","Phasor summary",40);
                tap("Hide summary"); return;
            case "equation": mode("Equation"); example("Equation"); break;
            case "matrix": mode("Matrix"); example("Matrix"); break;
            case "complex": mode("Complex"); example("Complex"); break;
            case "vector": mode("Vector"); example("Vector"); break;
            case "steps": type("(15+7)/(3^2-5)"); press("Enter"); contains("5.5"); break;
            default: throw new AssertionError("Unexpected test");
        }
        tap("Steps");
        waitFor("document.querySelector('[aria-label=\"Solution steps\"] .katex') && document.body.innerText.includes('AI-generated steps')","Rendered steps",40);
        tap("Copy LaTeX");
        js("document.querySelector('[aria-label=\"Close explanation\"]').click()");
    }

    int photoId() { return Integer.parseInt(args.getString("photo","0")); }

    void inspectScan() throws Exception {
        String review = "document.querySelector('[aria-label=\"Review scan\"]')";
        waitFor(review+" || document.querySelector('[role=status]')?.innerText.includes('Review the expression') || document.body.innerText.includes('Retry photo')","Scan result",65);
        report("Reading: "+js("window.qaMath"));
        report("Review: "+js(review+"?.innerText || 'Calculate'"));
        if ("true".equals(js("document.body.innerText.includes('Retry photo')"))) throw new AssertionError("Scan rejected");
        String title = js(review+"?.querySelector('strong')?.innerText || 'Calculate'").replace("\"","");
        if (title.equals("Indefinite integral") || title.equals("Derivative")) return;
        js(review+"?.querySelector('button')?.click()");
        Thread.sleep(900);
        if (title.equals("Equation")) choose("Solve ");
        else if (!title.equals("Graph")) press("Enter");
        Thread.sleep(800);
        report("Display: "+js("[document.body.innerText.slice(0,1150),Array.from(document.querySelectorAll('input:not([type=password]):not([type=file])')).slice(0,12).map(e=>e.value.slice(0,90))]"));
    }

    void sendPhoto() throws Exception {
        // Record frame dimensions and contrast only for the generated fixture.
        report("Image metrics: "+js("(()=>{const i=document.querySelector('img[alt*=\"math\" i]');"+
            "const c=document.createElement('canvas');c.width=c.height=96;const g=c.getContext('2d');"+
            "g.drawImage(i,0,0,96,96);const a=g.getImageData(0,0,96,96).data.filter((v,n)=>n%4===0);"+
            "const columns=Array.from({length:24},(_,x)=>Math.min(...a.filter((_,n)=>(n%96>>2)===x)));"+
            "return [i.naturalWidth,i.naturalHeight,Math.min(...a),Math.max(...a),a.filter(v=>v<100).length,columns]})()"));
        tap("Send to Gemini");
        if (photoId() > 0) { inspectScan(); return; }
        waitFor("document.body.innerText.replace(/\\s/g,'').includes('12+30')","Transcription 12 + 30",40);
        report("Gemini transcribed 12 + 30");
        if ("true".equals(js("document.body.innerText.includes('Open Calculate')"))) tap("Open Calculate");
        press("Enter"); contains("≈42");
        report("Local result 42");
    }

    void photo(String which) throws Exception {
        if (!live()) js("localStorage.setItem('calclab_gemini_api_key',crypto.randomUUID())");
        waitFor("document.hasFocus()","WebView focus",30);
        js("document.querySelector('[aria-label=\"Scan or upload math\"]').click()");
        if (which.equals("camera")) {
            tap("Camera");
            report("Waiting for camera permission");
            waitFor("document.querySelector('video')?.videoWidth","No video",40);
            tap("Capture");
            waitFor("document.querySelector('img[alt=\"Review captured math\"]')?.naturalWidth","Capture",6);
            tap("Retake");
            waitFor("document.querySelector('video')?.videoWidth","Retake",10);
            if (live()) { Thread.sleep(1500); tap("Capture"); sendPhoto(); } else tap("Cancel");
            report("Capture and retake passed");
        } else if ("true".equals(js("Array.from(document.querySelectorAll('button')).some(b=>b.textContent.trim()==='Upload')"))) {
            tap("Upload");
            report("Waiting for native Android picker");
        } else {
            waitFor("document.querySelector('input[type=file]')","Upload option",5);
            js("document.addEventListener('change',e=>{const f=e.target.files?.[0];if(f){window.qaFile=[f.size,f.type==='image/png'];"+
               "f.arrayBuffer().then(b=>window.qaFile.push(b.byteLength),()=>window.qaFile.push(-1))}},true)");
            String xy = js("(()=>{const el=[...document.querySelectorAll('label')].find(b=>b.textContent.trim()==='Upload');el.scrollIntoView({block:'center'});const r=el.getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2,devicePixelRatio]})()");
            org.json.JSONArray a = new org.json.JSONArray(xy);
            float x=(float)(a.getDouble(0)*a.getDouble(2));
            float y=(float)(a.getDouble(1)*a.getDouble(2));
            long now=SystemClock.uptimeMillis();
            for (int action : new int[]{0,1}) {
                MotionEvent ev=MotionEvent.obtain(now,SystemClock.uptimeMillis(),action,x,y,0);
                ev.setSource(InputDevice.SOURCE_TOUCHSCREEN);
                runOnMainSync(()->view.dispatchTouchEvent(ev));
                ev.recycle();
                Thread.sleep(100);
            }
            report("Waiting for Android picker");
        }
        if (which.equals("gallery")) {
            waitFor("document.querySelector('img[alt=\"Math photo preview\"]')?.naturalWidth","Gallery preview",95);
            tap("Rotate left");
            if (photoId() <= 8) tap("Rotate right");
            if (live()) sendPhoto(); else tap("Discard");
            report("Gallery preview and rotation passed");
        }
        if (!live()) js("localStorage.removeItem('calclab_gemini_api_key')");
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
            // Only inspect the math fixtures. Never inspect headers,
            // keys, explanations or any data from the device outside this test.
            if (live() && (test.equals("fix") || test.equals("gallery") || test.equals("camera"))) {
                js("(()=>{const send=window.fetch.bind(window);window.fetch=async(...args)=>{"+
                   "const r=await send(...args);window.qaStatus=r.status;"+
                   "if(r.ok)r.clone().json().then(j=>{const out=JSON.parse(j.candidates[0].content.parts.filter(p=>!p.thought).map(p=>p.text).join(''));"+
                   "if(out.kind)window.qaMath=[out.kind,out.parts,out.unit];"+
                   "const s=out.fixedExpression??out.parts?.[0];window.qaNumber=typeof s==='string'&&s.length<32?s.replace(/[^0-9+(). \\-=]/g,'?'):'other';}).catch(()=>{});"+
                   "return r;};})()");
            }
            switch(test) {
                case "setup": setup(); break;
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
                case "camera": case "gallery": photo(test); break;
                default: liveFeature(test);
            }
            out.putString("stream","PASS "+test);
            finish(Activity.RESULT_OK,out);
        } catch(Throwable t) {
            if (!live()) {
                try { report("Screen: "+js("document.body.innerText.slice(0,420)")); } catch(Exception ignored) {}
            } else {
                try {
                    for (String reason : new String[]{"No preview available","Choose a JPEG","Could not open","Could not prepare","Could not verify","unreadable data","empty response","no result","proposed","usable correction","changed a number","still gives","No readable","closer photo","key first","permission denied","Syntax ERROR","Connected","Reading photo"}) {
                        if ("true".equals(js("document.body.innerText.includes('"+reason+"')"))) report("Status: "+reason);
                    }
                    report("Alert present: "+js("!!document.querySelector('[role=alert]')"));
                    report("File metrics: "+js("[window.qaFile,document.querySelector('img')?.complete,document.body.innerText.includes('No preview available')]"));
                    report("Fixture: "+js("[window.qaStatus,window.qaNumber,document.hasFocus(),!!document.querySelector('img[alt=\"Math photo preview\"]')]"));
                    report("Scan response present: "+js("!!document.querySelector('[aria-label=\"Review scan\"]')"));
                    for (String reason : new String[]{"Google rejected","usage limit","unavailable","could not use","Could not reach","too long","No matching","unexpected reply","No readable","try again","Retry photo","Review the expression","Open Calculate","Camera permission","Camera unavailable"}) {
                        if ("true".equals(js("document.body.innerText.includes('"+reason+"')"))) report("Status: "+reason);
                    }
                } catch(Exception ignored) {}
            }
            if (live()) {
                for (StackTraceElement frame : t.getStackTrace()) {
                    if (frame.getClassName().equals(ReleaseTest.class.getName())) report("Test line "+frame.getLineNumber());
                }
            }
            out.putString("stream","FAILED "+(live() && !(t instanceof AssertionError) ? t.getClass().getSimpleName() : t.toString()));
            finish(Activity.RESULT_CANCELED,out);
        }
    }
}
