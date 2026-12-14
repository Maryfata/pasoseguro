package app.pasoseguro;

import android.os.Build;
import android.os.Bundle;
import android.view.WindowManager;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // De orilla a orilla antes de crear la vista, como pide Android.
        EdgeToEdge.enable(this);
        super.onCreate(savedInstanceState);
        // En apps recientes no se ven glucosas, medicinas ni fotos de los pies.
        if (Build.VERSION.SDK_INT >= 33) {
            setRecentsScreenshotEnabled(false);
        } else {
            getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
        }
    }
}
