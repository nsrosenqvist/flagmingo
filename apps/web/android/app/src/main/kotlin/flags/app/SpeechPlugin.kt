package flags.app

import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * The phone's speech engine for the web app, which picks the voice and the pace (`src/infrastructure/speech/AndroidSpeaker.ts`):
 * - the event `voices` tells every voice that can speak now, when the engine has started, after `list`, and when the app is seen
 *   again, since a language may have been installed meanwhile; none when the phone has no engine;
 * - `speak` says a text in one of them, cutting the line before, and answers `starting` when it can't, since the engine is starting
 *   over: the page keeps the line until the voices are told again; `stop` cuts it, as leaving the app does;
 * - the event `over` tells that a line is over, by the number it was asked for with: said, cut, or not said at all.
 *
 * Everything runs on the thread Capacitor calls its plugins on; the end too, which the bridge runs before it lets that thread go.
 */
@CapacitorPlugin(name = "Speech")
class SpeechPlugin : Plugin() {
    private var engine: TextToSpeech? = null
    private var isReady = false
    /** The phone's chosen engine when this one started: another may be chosen in the phone's settings. */
    private var chosen: String? = null
    private var voices: Map<String, Voice> = emptyMap()

    override fun load() = onPluginThread(::start)

    override fun handleOnResume() = onPluginThread {
        val engine = engine
        when {
            engine == null -> start()
            !isReady -> Unit
            engine.defaultEngine != chosen -> {
                engine.shutdown()
                start()
            }
            else -> tell()
        }
    }

    // Out of sight, not merely beside another app. The page cuts a round's line too, but its script may be held before it hears.
    override fun handleOnStop() = onPluginThread { engine?.stop() }

    override fun handleOnDestroy() = onPluginThread {
        engine?.shutdown()
        engine = null
    }

    @PluginMethod
    fun list(call: PluginCall) {
        // An engine that is starting tells by itself.
        if (isReady || engine == null) tell()
        call.resolve()
    }

    @PluginMethod
    fun speak(call: PluginCall) {
        if (engine != null && !isReady) {
            call.resolve(JSObject().put("starting", true))
            return
        }
        val line = call.getInt("line").toString()
        val isQueued = say(call.getString("text"), voices[call.getString("voice")], call.getFloat("rate") ?: 1f, line)
        call.resolve(JSObject().put("starting", false))
        if (!isQueued) over(line)
    }

    @PluginMethod
    fun stop(call: PluginCall) {
        engine?.stop()
        call.resolve()
    }

    /** Whether the engine took the line, whose end it then tells. */
    private fun say(text: String?, voice: Voice?, rate: Float, line: String): Boolean {
        val engine = engine
        if (engine == null || voice == null) return false
        engine.setVoice(voice)
        engine.setSpeechRate(rate)
        return engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, line) == TextToSpeech.SUCCESS
    }

    private fun over(line: String?) {
        notifyListeners("over", JSObject().put("line", line?.toIntOrNull()))
    }

    /** The engine tells it on threads of its own. */
    private val ends = object : UtteranceProgressListener() {
        override fun onStart(line: String?) = Unit

        override fun onDone(line: String?) = onPluginThread { over(line) }

        @Deprecated("The engine tells an error's code too, which this is called for.")
        override fun onError(line: String?) = onPluginThread { over(line) }

        override fun onStop(line: String?, interrupted: Boolean) = onPluginThread { over(line) }
    }

    private fun start() {
        isReady = false
        // The last engine's voices can't speak in this one.
        voices = emptyMap()
        lateinit var started: TextToSpeech
        // Without an engine it answers inside the constructor: posted, the answer always finds `engine` set.
        started = TextToSpeech(context.applicationContext) { status -> onPluginThread { if (engine === started) answered(status) } }
        started.setOnUtteranceProgressListener(ends)
        engine = started
    }

    private fun answered(status: Int) {
        isReady = status == TextToSpeech.SUCCESS
        if (isReady) {
            chosen = engine?.defaultEngine
        } else {
            engine?.shutdown()
            engine = null
        }
        tell()
    }

    private fun tell() {
        voices = engine?.voices.orEmpty().filter { TextToSpeech.Engine.KEY_FEATURE_NOT_INSTALLED !in it.features.orEmpty() }.associateBy { it.name }
        // The engine's set has no order; this one is the same at every start. The page chooses.
        val listed = voices.values.sortedBy(Voice::getName).map {
            JSObject()
                .put("id", it.name)
                .put("lang", voiceTag(it.locale))
                .put("localService", !it.isNetworkConnectionRequired)
                .put("quality", it.quality)
        }
        notifyListeners("voices", JSObject().put("voices", JSArray(listed)))
    }

    private fun onPluginThread(run: () -> Unit) = bridge.execute(run)
}
