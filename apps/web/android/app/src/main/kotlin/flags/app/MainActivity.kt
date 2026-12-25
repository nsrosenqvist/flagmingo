package flags.app

import android.media.AudioManager
import android.os.Bundle
import android.view.WindowManager
import androidx.activity.OnBackPressedCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    /**
     * Keeps the screen on while the app is in front, as a game does: a child thinking over a question shouldn't have the phone dim and
     * lock. The flag belongs to the window, so Android lets the screen sleep as usual once the app leaves the foreground, and it needs
     * no permission, unlike a wake lock.
     *
     * Android's splash goes at the app's first frame, the WebView's own before the page has drawn: that is the page's color, light or
     * dark (@color/page, as the window behind it), so the splash gives way to the page's own ground and the app comes up on it.
     */
    override fun onCreate(savedInstanceState: Bundle?) {
        installSplashScreen()
        // Before the bridge starts, as Capacitor asks of an app's own plugins.
        registerPlugin(SpeechPlugin::class.java)
        super.onCreate(savedInstanceState)
        bridge?.webView?.setBackgroundColor(getColor(R.color.page))
        enableEdgeToEdge()
        // The volume keys set how loud the game speaks, also while it is silent.
        volumeControlStream = AudioManager.STREAM_MUSIC
        onBackPressedDispatcher.addCallback(this, back)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
    }

    /**
     * The phone's Back, asked of the page (`src/infrastructure/androidBack.ts`): true when it closes something, false with nothing
     * left to close. Then the app goes to the background, as with Home, and so it does when the page doesn't answer in time. The page
     * acts only if it reads the question before a deadline that comes earlier than the wait ends: a page that closed something has
     * then always answered before the app leaves, and one that answers after has done nothing.
     */
    private val back = object : OnBackPressedCallback(true) {
        private var asked: Runnable? = null

        override fun handleOnBackPressed() {
            val page = bridge?.webView
            if (page == null) {
                moveTaskToBack(true)
                return
            }
            if (asked != null) return
            val unanswered = Runnable {
                asked = null
                moveTaskToBack(true)
            }
            asked = unanswered
            page.postDelayed(unanswered, ANSWER_WITHIN_MS)
            val answerBy = System.currentTimeMillis() + ACT_WITHIN_MS
            page.evaluateJavascript("window.flagsBack?.($answerBy)") { answer ->
                // Too late: the app has already left.
                if (asked !== unanswered) return@evaluateJavascript
                page.removeCallbacks(unanswered)
                asked = null
                if (answer != "true") moveTaskToBack(true)
            }
        }
    }

    private companion object {
        /** A page that works answers within a frame or two. */
        const val ANSWER_WITHIN_MS = 1_500L

        /** Leaves the page's answer, once it has acted, half a second to come back before the wait ends. */
        const val ACT_WITHIN_MS = 1_000L
    }
}
