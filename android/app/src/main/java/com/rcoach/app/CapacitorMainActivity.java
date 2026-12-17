package com.rcoach.app;

import android.os.Bundle;

import com.getcapacitor.BridgeActivity;

public class CapacitorMainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugins locaux à l'app : à enregistrer avant super.onCreate (création du bridge).
        registerPlugin(CacheFilePlugin.class);
        super.onCreate(savedInstanceState);
        setTheme(R.style.AppTheme_NoActionBar);
    }
}
