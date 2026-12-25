package flags.app

import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Test

class VoiceTagTest {
    @Test
    fun `a locale's own tag`() {
        assertEquals("sv-SE", voiceTag(Locale("sv", "SE")))
        assertEquals("en", voiceTag(Locale("en")))
    }

    @Test
    fun `an engine's three letters become two`() {
        assertEquals("sv-SE", voiceTag(Locale("swe", "SWE")))
        assertEquals("en-US", voiceTag(Locale("eng", "USA", "f00")))
    }

    @Test
    fun `a code without two letters is kept`() = assertEquals("yue-419", voiceTag(Locale("yue", "419")))
}
