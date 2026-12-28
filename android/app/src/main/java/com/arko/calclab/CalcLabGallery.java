package com.arko.calclab;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.MediaStore;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

/** Return the selected photo's temporary read grant without requesting library access. */
@CapacitorPlugin(name = "CalcLabGallery")
public class CalcLabGallery extends Plugin {
    @PluginMethod
    public void pick(PluginCall call) {
        Intent picker = Build.VERSION.SDK_INT >= 33
            ? new Intent(MediaStore.ACTION_PICK_IMAGES)
            : new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
        picker.setType("image/*");
        startActivityForResult(call, picker, "selected");
    }

    @ActivityCallback
    private void selected(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK) {
            call.resolve(new JSObject());
            return;
        }
        Uri uri = result.getData() == null ? null : result.getData().getData();
        if (uri == null || !"content".equals(uri.getScheme())) {
            call.reject("Photo unavailable");
            return;
        }
        JSObject photo = new JSObject();
        photo.put("uri", uri.toString());
        call.resolve(photo);
    }
}
