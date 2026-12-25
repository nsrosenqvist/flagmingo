package flags.app

import java.util.Locale

/**
 * A voice's language as the web app reads it (BCP 47, `sv-SE`). Some engines name theirs in three letters (`swe`, `SWE`), which no
 * tag the game asks for would match.
 */
fun voiceTag(locale: Locale): String {
    val language = Locale.getISOLanguages().find { threeLetters { Locale(it).isO3Language } == locale.language } ?: locale.language
    val country = Locale.getISOCountries().find { threeLetters { Locale("", it).isO3Country } == locale.country } ?: locale.country
    return if (country.isEmpty()) language else "$language-$country"
}

/** Java throws where a code has no three letters. */
private fun threeLetters(code: () -> String): String? = runCatching(code).getOrNull()
