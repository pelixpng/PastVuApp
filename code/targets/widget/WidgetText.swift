import Foundation

/// The widgets' few words, in the app's 17 languages, by the device's language (a widget does not
/// get the language picked inside the app). Where the app has the same words, they are its own:
/// "Nearby photos" and its load error (photo.nearby, map.nearbyError in core/i18n), the history
/// (collection.historyTitle, shortened).
enum WidgetText {
  struct Words {
    let historyName: String
    let historyDescription: String
    let selectionName: String
    let selectionDescription: String
    /// The history and the selection, before any photo has been viewed.
    let nothingViewed: String
    let nearbyName: String
    let nearbyDescription: String
    let noLocation: String
    let empty: String
    let failed: String
  }

  /// The device's first language, if it is one of the app's; else English.
  static var code: String {
    let first = Locale.preferredLanguages.first.map {
      Locale(identifier: $0).language.languageCode?.identifier ?? "en"
    }
    return first.flatMap { words[$0] == nil ? nil : $0 } ?? "en"
  }

  static var current: Words { words[code]! }

  /// The widget gallery's sample place, for its sample photos.
  static var samplePlace: WidgetPlace {
    ["ru", "uk", "be", "sr"].contains(code)
      ? WidgetPlace(city: "Санкт-Петербург", district: "Петроградский")
      : WidgetPlace(city: "Saint Petersburg", district: "Petrogradsky")
  }

  /// As the app's formatDistance (core/utils/formatNumber.ts): whole metres under 100 m, tens of
  /// metres up to a kilometre, then kilometres with one decimal; its units (map.distanceM and
  /// distanceKm), Cyrillic where its language writes them so, and the language's decimal mark.
  static func distance(_ metres: Double) -> String {
    let cyrillic = ["ru", "uk", "be", "sr"].contains(code)
    let number = NumberFormatter()
    number.locale = Locale(identifier: code)
    number.numberStyle = .decimal
    let rounded = metres < 100 ? metres.rounded() : (metres / 10).rounded() * 10
    if rounded < 1000 {
      number.maximumFractionDigits = 0
      let value = number.string(from: NSNumber(value: rounded)) ?? "\(Int(rounded))"
      return "\(value) \(cyrillic ? "м" : "m")"
    }
    number.minimumFractionDigits = 1
    number.maximumFractionDigits = 1
    let value = number.string(from: NSNumber(value: metres / 1000)) ?? ""
    return "\(value) \(cyrillic ? "км" : "km")"
  }

  private static let words: [String: Words] = [
    "ru": Words(
      historyName: "История", historyDescription: "Последние 5 просмотренных фотографий.",
      selectionName: "Подборка", selectionDescription: "Подборка ранее просмотренных фотографий.",
      nothingViewed: "Нет фото для просмотра",
      nearbyName: "Фото рядом", nearbyDescription: "Старые фотографии, снятые рядом с вами.",
      noLocation: "Разрешите PastVu доступ к геопозиции, чтобы видеть фото рядом.",
      empty: "Рядом нет фото", failed: "Не удалось загрузить фото рядом"),
    "en": Words(
      historyName: "History", historyDescription: "The last 5 photos you viewed.",
      selectionName: "Selection", selectionDescription: "A selection of photos you have viewed.",
      nothingViewed: "No photos to show",
      nearbyName: "Nearby photos", nearbyDescription: "Old photos taken near you.",
      noLocation: "Allow PastVu to use your location to see photos nearby.",
      empty: "No photos nearby", failed: "Couldn’t load nearby photos"),
    "uk": Words(
      historyName: "Історія", historyDescription: "Останні 5 переглянутих фотографій.",
      selectionName: "Добірка", selectionDescription: "Добірка раніше переглянутих фотографій.",
      nothingViewed: "Немає фото для перегляду",
      nearbyName: "Фото поруч", nearbyDescription: "Старі фотографії, зняті поруч із вами.",
      noLocation: "Дозвольте PastVu доступ до геопозиції, щоб бачити фото поруч.",
      empty: "Поруч немає фото", failed: "Не вдалося завантажити фото поруч"),
    "be": Words(
      historyName: "Гісторыя", historyDescription: "Апошнія 5 праглядзеных фотаздымкаў.",
      selectionName: "Падборка", selectionDescription: "Падборка раней праглядзеных фотаздымкаў.",
      nothingViewed: "Няма фота для прагляду",
      nearbyName: "Фота побач", nearbyDescription: "Старыя фотаздымкі, зробленыя побач з вамі.",
      noLocation: "Дазвольце PastVu доступ да геапазіцыі, каб бачыць фота побач.",
      empty: "Побач няма фота", failed: "Не ўдалося загрузіць фота побач"),
    "pl": Words(
      historyName: "Historia", historyDescription: "Ostatnie 5 obejrzanych zdjęć.",
      selectionName: "Wybór zdjęć", selectionDescription: "Wybór wcześniej obejrzanych zdjęć.",
      nothingViewed: "Brak zdjęć do wyświetlenia",
      nearbyName: "Zdjęcia w pobliżu", nearbyDescription: "Stare zdjęcia zrobione w pobliżu.",
      noLocation: "Zezwól PastVu na dostęp do lokalizacji, aby widzieć zdjęcia w pobliżu.",
      empty: "Brak zdjęć w pobliżu", failed: "Nie udało się wczytać zdjęć w pobliżu"),
    "de": Words(
      historyName: "Verlauf", historyDescription: "Die letzten 5 angesehenen Fotos.",
      selectionName: "Auswahl", selectionDescription: "Eine Auswahl bereits angesehener Fotos.",
      nothingViewed: "Keine Fotos zum Anzeigen",
      nearbyName: "Fotos in der Nähe", nearbyDescription: "Alte Fotos aus Ihrer Umgebung.",
      noLocation: "Erlauben Sie PastVu den Zugriff auf Ihren Standort, um Fotos in der Nähe zu sehen.",
      empty: "Keine Fotos in der Nähe", failed: "Fotos in der Nähe konnten nicht geladen werden"),
    "cs": Words(
      historyName: "Historie", historyDescription: "Posledních 5 prohlížených fotografií.",
      selectionName: "Výběr", selectionDescription: "Výběr dříve prohlížených fotografií.",
      nothingViewed: "Žádné fotografie k zobrazení",
      nearbyName: "Fotografie v okolí", nearbyDescription: "Staré fotografie pořízené ve vašem okolí.",
      noLocation: "Povolte PastVu přístup k poloze, abyste viděli fotografie v okolí.",
      empty: "V okolí nejsou žádné fotografie", failed: "Fotografie v okolí se nepodařilo načíst"),
    "hu": Words(
      historyName: "Előzmények", historyDescription: "Az utolsó 5 megtekintett fotó.",
      selectionName: "Válogatás", selectionDescription: "Válogatás a korábban megtekintett fotókból.",
      nothingViewed: "Nincs megjeleníthető fotó",
      nearbyName: "Közeli fotók", nearbyDescription: "A közelben készült régi fotók.",
      noLocation: "Engedélyezze a PastVu számára a helyhozzáférést a közeli fotókhoz.",
      empty: "Nincsenek fotók a közelben", failed: "Nem sikerült betölteni a közeli fotókat"),
    "fi": Words(
      historyName: "Historia", historyDescription: "Viimeiset 5 katsomaasi kuvaa.",
      selectionName: "Valikoima", selectionDescription: "Valikoima aiemmin katsomiasi kuvia.",
      nothingViewed: "Ei näytettäviä kuvia",
      nearbyName: "Lähistön kuvat", nearbyDescription: "Vanhoja kuvia läheltäsi.",
      noLocation: "Salli PastVun käyttää sijaintiasi, niin näet lähistön kuvat.",
      empty: "Lähistöllä ei ole kuvia", failed: "Lähistön kuvien lataus epäonnistui"),
    "et": Words(
      historyName: "Ajalugu", historyDescription: "Viimased 5 vaadatud fotot.",
      selectionName: "Valik", selectionDescription: "Valik varem vaadatud fotodest.",
      nothingViewed: "Pole fotosid, mida näidata",
      nearbyName: "Lähedal olevad fotod", nearbyDescription: "Vanad fotod teie lähedalt.",
      noLocation: "Lubage PastVu-l kasutada teie asukohta, et näha lähedal olevaid fotosid.",
      empty: "Lähedal pole fotosid", failed: "Lähedal olevate fotode laadimine ebaõnnestus"),
    "lv": Words(
      historyName: "Vēsture", historyDescription: "Pēdējās 5 skatītās fotogrāfijas.",
      selectionName: "Izlase", selectionDescription: "Izlase no agrāk skatītām fotogrāfijām.",
      nothingViewed: "Nav fotogrāfiju, ko parādīt",
      nearbyName: "Fotogrāfijas tuvumā", nearbyDescription: "Vecas fotogrāfijas, kas uzņemtas jūsu tuvumā.",
      noLocation: "Atļaujiet PastVu piekļuvi atrašanās vietai, lai redzētu fotogrāfijas tuvumā.",
      empty: "Tuvumā nav fotogrāfiju", failed: "Neizdevās ielādēt fotogrāfijas tuvumā"),
    "lt": Words(
      historyName: "Istorija", historyDescription: "Paskutinės 5 peržiūrėtos nuotraukos.",
      selectionName: "Rinkinys", selectionDescription: "Anksčiau peržiūrėtų nuotraukų rinkinys.",
      nothingViewed: "Nėra nuotraukų peržiūrai",
      nearbyName: "Nuotraukos netoliese", nearbyDescription: "Senos nuotraukos, darytos netoli jūsų.",
      noLocation: "Leiskite PastVu naudoti jūsų vietą, kad matytumėte nuotraukas netoliese.",
      empty: "Netoliese nuotraukų nėra", failed: "Nepavyko įkelti nuotraukų netoliese"),
    "sr": Words(
      historyName: "Историја", historyDescription: "Последњих 5 прегледаних фотографија.",
      selectionName: "Избор", selectionDescription: "Избор раније прегледаних фотографија.",
      nothingViewed: "Нема фотографија за приказ",
      nearbyName: "Фотографије у близини", nearbyDescription: "Старе фотографије снимљене у вашој близини.",
      noLocation: "Дозволите PastVu приступ локацији да бисте видели фотографије у близини.",
      empty: "У близини нема фотографија", failed: "Није успело учитавање фотографија у близини"),
    "hr": Words(
      historyName: "Povijest", historyDescription: "Zadnjih 5 pregledanih fotografija.",
      selectionName: "Izbor", selectionDescription: "Izbor ranije pregledanih fotografija.",
      nothingViewed: "Nema fotografija za prikaz",
      nearbyName: "Fotografije u blizini", nearbyDescription: "Stare fotografije snimljene u vašoj blizini.",
      noLocation: "Dopustite aplikaciji PastVu pristup lokaciji kako biste vidjeli fotografije u blizini.",
      empty: "U blizini nema fotografija", failed: "Učitavanje fotografija u blizini nije uspjelo"),
    "fr": Words(
      historyName: "Historique", historyDescription: "Les 5 dernières photos consultées.",
      selectionName: "Sélection", selectionDescription: "Une sélection de photos déjà consultées.",
      nothingViewed: "Aucune photo à afficher",
      nearbyName: "Photos à proximité", nearbyDescription: "Photos anciennes prises près de vous.",
      noLocation: "Autorisez PastVu à accéder à votre position pour voir les photos à proximité.",
      empty: "Aucune photo à proximité", failed: "Impossible de charger les photos à proximité"),
    "es": Words(
      historyName: "Historial", historyDescription: "Las últimas 5 fotos que has visto.",
      selectionName: "Selección", selectionDescription: "Una selección de fotos que ya has visto.",
      nothingViewed: "No hay fotos para mostrar",
      nearbyName: "Fotos cercanas", nearbyDescription: "Fotos antiguas tomadas cerca de ti.",
      noLocation: "Permite que PastVu use tu ubicación para ver fotos cercanas.",
      empty: "No hay fotos cerca", failed: "No se pudieron cargar las fotos cercanas"),
    "pt": Words(
      historyName: "Histórico", historyDescription: "As últimas 5 fotos que você viu.",
      selectionName: "Seleção", selectionDescription: "Uma seleção de fotos que você já viu.",
      nothingViewed: "Nenhuma foto para mostrar",
      nearbyName: "Fotos próximas", nearbyDescription: "Fotos antigas tiradas perto de você.",
      noLocation: "Permita que o PastVu use sua localização para ver fotos próximas.",
      empty: "Nenhuma foto por perto", failed: "Não foi possível carregar as fotos próximas"),
  ]
}
