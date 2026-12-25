package com.threewinone.boardgames;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import com.android.billingclient.api.AcknowledgePurchaseParams;
import com.android.billingclient.api.BillingClient;
import com.android.billingclient.api.BillingClientStateListener;
import com.android.billingclient.api.BillingFlowParams;
import com.android.billingclient.api.BillingResult;
import com.android.billingclient.api.PendingPurchasesParams;
import com.android.billingclient.api.ProductDetails;
import com.android.billingclient.api.Purchase;
import com.android.billingclient.api.QueryProductDetailsParams;
import com.android.billingclient.api.QueryPurchasesParams;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import org.json.JSONArray;
import org.json.JSONObject;

/** Google Play purchases. The page calls owned / prices / buy / restore; the app answers with shopChanged(). */
public class Shop {
    /** The same ids must exist in Play Console as one-time products. */
    static final List<String> IDS = Arrays.asList("skin_foot", "skin_bask", "skin_vol", "skin_ten", "skin_base", "skin_ice", "skins_sport");
    private final Activity app;
    private final WebView web;
    private final SharedPreferences saved;
    private final Map<String, ProductDetails> products = new ConcurrentHashMap<>();
    private final BillingClient play;

    Shop(Activity app, WebView web) {
        this.app = app;
        this.web = web;
        saved = app.getSharedPreferences("shop", 0);
        play = BuildConfig.DEMO ? null : BillingClient.newBuilder(app)
            .setListener((result, list) -> {
                int code = result.getResponseCode();
                if (code == BillingClient.BillingResponseCode.OK && list != null) take(list, false);
                else if (code == BillingClient.BillingResponseCode.ITEM_ALREADY_OWNED) refresh();
                else if (code != BillingClient.BillingResponseCode.USER_CANCELED) tell("הקנייה לא הושלמה, ולא חויבת. נסה שוב");
            })
            .enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
            .enableAutoServiceReconnection().build();
        if (play != null) connect();
    }

    private void connect() {
        play.startConnection(new BillingClientStateListener() {
            @Override public void onBillingSetupFinished(BillingResult r) {
                if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) { loadProducts(); refresh(); }
            }
            @Override public void onBillingServiceDisconnected() { }
        });
    }

    private void loadProducts() {
        List<QueryProductDetailsParams.Product> ask = new ArrayList<>();
        for (String id : IDS) ask.add(QueryProductDetailsParams.Product.newBuilder().setProductId(id).setProductType(BillingClient.ProductType.INAPP).build());
        play.queryProductDetailsAsync(QueryProductDetailsParams.newBuilder().setProductList(ask).build(), (r, found) -> {
            if (r.getResponseCode() != BillingClient.BillingResponseCode.OK) return;
            for (ProductDetails d : found.getProductDetailsList()) products.put(d.getProductId(), d);
            tell(null);
        });
    }

    /** Reads what this Google account owns. Also covers a new phone and a refund. */
    void refresh() {
        if (play == null || !play.isReady()) return;
        if (products.isEmpty()) loadProducts();
        play.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(BillingClient.ProductType.INAPP).build(), (r, list) -> {
            if (r.getResponseCode() == BillingClient.BillingResponseCode.OK) take(list, true);
        });
    }

    private void take(List<Purchase> list, boolean all) {
        Set<String> before = saved.getStringSet("owned", new HashSet<>()), now = new HashSet<>();
        if (!all) now.addAll(before);
        boolean waiting = false;
        for (Purchase p : list) {
            if (p.getPurchaseState() != Purchase.PurchaseState.PURCHASED) { waiting = true; continue; }
            now.addAll(p.getProducts());
            if (!p.isAcknowledged()) // without this Google refunds the buyer after three days
                play.acknowledgePurchase(AcknowledgePurchaseParams.newBuilder().setPurchaseToken(p.getPurchaseToken()).build(), r -> { });
        }
        if (!now.equals(before)) { saved.edit().putStringSet("owned", now).apply(); tell(null); }
        else if (waiting && !all) tell("התשלום ממתין לאישור. הסקין ייפתח לבד כשיאושר");
    }

    private void tell(String note) {
        app.runOnUiThread(() -> web.evaluateJavascript("window.shopChanged&&shopChanged(" + (note == null ? "" : JSONObject.quote(note)) + ")", null));
    }

    @JavascriptInterface public String owned() { return new JSONArray(saved.getStringSet("owned", new HashSet<>())).toString(); }

    @JavascriptInterface public String prices() {
        JSONObject o = new JSONObject();
        try {
            if (BuildConfig.DEMO) for (String id : IDS) o.put(id, id.equals("skins_sport") ? "14.90 ₪" : "4.90 ₪");
            else for (ProductDetails d : products.values())
                if (d.getOneTimePurchaseOfferDetails() != null) o.put(d.getProductId(), d.getOneTimePurchaseOfferDetails().getFormattedPrice());
        } catch (org.json.JSONException e) { return "{}"; }
        return o.toString();
    }

    @JavascriptInterface public void buy(String id) {
        if (!IDS.contains(id)) return;
        app.runOnUiThread(() -> {
            if (BuildConfig.DEMO) { demo(id); return; }
            ProductDetails d = products.get(id);
            if (d == null) { tell("החנות לא זמינה כרגע"); return; }
            play.launchBillingFlow(app, BillingFlowParams.newBuilder().setProductDetailsParamsList(
                List.of(BillingFlowParams.ProductDetailsParams.newBuilder().setProductDetails(d).build())).build());
        });
    }

    @JavascriptInterface public void restore() {
        app.runOnUiThread(() -> {
            if (BuildConfig.DEMO) { saved.edit().clear().apply(); tell(null); return; } // the trial build starts over
            refresh();
            android.widget.Toast.makeText(app, "הרכישות עודכנו", android.widget.Toast.LENGTH_SHORT).show();
        });
    }

    /** Trial build only: a pretend purchase, no money. */
    private void demo(String id) {
        new AlertDialog.Builder(app).setTitle("גרסת ניסיון").setMessage("קנייה לדוגמה, בלי תשלום אמיתי")
            .setPositiveButton("קנה", (a, b) -> {
                Set<String> now = new HashSet<>(saved.getStringSet("owned", new HashSet<>()));
                now.add(id);
                saved.edit().putStringSet("owned", now).apply();
                tell(null);
            }).setNegativeButton("ביטול", null).show();
    }

    void close() { if (play != null) play.endConnection(); }
}
