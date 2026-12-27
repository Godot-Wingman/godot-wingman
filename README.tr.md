<div align="center">

# <img src="docs/images/logo.png" alt="Godot Wingman logo: a W with two wings" width="38" align="top"> Godot Wingman

**Herhangi bir yapay zekâ asistanının Godot editörünü bir insan gibi kullanmasını sağlayan, bilgisayarında çalışan bir MCP sunucusu.** Editörü görebilir, sahne kurabilir, inspector'dan özellik değiştirebilir, script yazıp kontrol edebilir, oyunu gerçek tuş girdileriyle oynayabilir, hataları okuyup düzeltebilir.

<p>
  <a href="https://github.com/Godot-Wingman/godot-wingman/releases"><picture><source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/release-light.svg"><img alt="Latest release" src="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/release.svg"></picture></a>&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="https://github.com/Godot-Wingman/godot-wingman/actions/workflows/ci.yml"><picture><source media="(prefers-color-scheme: light)" srcset="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/tests-light.svg"><img alt="Tests" src="https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/badges/tests.svg"></picture></a>&nbsp;&nbsp;&nbsp;&nbsp;
  <picture><source media="(prefers-color-scheme: light)" srcset="docs/images/badges/godot-light.svg"><img alt="Godot 4.5 and newer" src="docs/images/badges/godot.svg"></picture>&nbsp;&nbsp;&nbsp;&nbsp;
  <a href="LICENSE"><picture><source media="(prefers-color-scheme: light)" srcset="docs/images/badges/license-light.svg"><img alt="License: AGPL-3.0" src="docs/images/badges/license.svg"></picture></a>
</p>

<p align="center"><sub>
  <a href="README.md">English</a> · <a href="README.tr.md">Türkçe</a> · <a href="README.es.md">Español</a> · <a href="README.pt-BR.md">Português (Brasil)</a> · <a href="README.de.md">Deutsch</a> · <a href="README.fr.md">Français</a> · <a href="README.ru.md">Русский</a> · <a href="README.zh-CN.md">简体中文</a> · <a href="README.ja.md">日本語</a> · <a href="README.ko.md">한국어</a>
</sub></p>

</div>

> **Resmi değildir.** Godot Wingman bir topluluk projesidir. Godot Foundation veya Godot Engine projesiyle bir bağı yoktur. "Godot", Godot Foundation'ın markasıdır.

> **Durum: erken geliştirme (0.x).** Kararlı hale gelip gerçek kullanıcılarla test edilmeden 1.0 çıkmayacak.

## Bilgiler

| | |
|---|---|
| Tür | Bilgisayarında çalışan MCP sunucusu (stdio) ve Godot editör addon'u |
| Çalıştığı yerler | Windows, macOS ve Linux'ta Godot 4.5 ve üstü |
| Oyun dilleri | GDScript, C#, GDExtension sınıfları (Rust, C++) |
| Kendiliğinden ayarlanan AI uygulamaları | Codex, Claude Desktop, Claude Code, Cursor, Windsurf, Antigravity, Kimi Code, Qwen Code, Grok Build, Hermes Agent. VS Code'daki GitHub Copilot proje başına. Stdio sunucusu başlatabilen her MCP istemcisi de çalışır |
| Araçlar | 20 grupta 130 araç, başlangıçta 5 grup açık: [docs/TOOLS.md](docs/TOOLS.md) |
| İşe yarar | Sahne ve script yazdırmak, oyunu çalıştırıp denetmek, hataları bulup düzeltmek |
| İşe yaramaz | Godot 4.4 ve altı, ya da sadece tarayıcıda çalışan AI sohbetleri |
| Fiyat | Ücretsiz, hesap gerekmez |

<p align="center">
  <a href="https://wingman.albis.dev"><b>Website</b></a> ·
  <a href="https://store.godotengine.org/asset/albis0/godot-wingman/"><b>Asset Store</b></a> ·
  <a href="#hızlı-kurulum"><b>Quick start</b></a> ·
  <a href="docs/INSTALL.md"><b>Installation guide</b></a> ·
  <a href="CHANGELOG.md"><b>Changelog</b></a>
</p>

<p align="center">
  <img src="docs/images/editor.png" alt="The Godot editor with the Godot Wingman panel in the right dock: a chat with Claude Code and the change it made" width="880">
</p>

<p align="center">
  <sub>Anonim kullanım sayıları (hangi araçların kaç kez çalıştığı, ne tür hatalar verdiği) yalnızca Godot'ta bir kez evet dersen gönderilir. Projen, dosyaların, prompt'ların ya da IP adresin asla gönderilmez. <a href="docs/TELEMETRY.md">Tam olarak ne gönderiliyor</a></sub>
</p>

## Hızlı kurulum

Tek komut. Windows (PowerShell):

```powershell
irm https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.ps1 | iex
```

macOS ve Linux:

```sh
curl -fsSL https://raw.githubusercontent.com/Godot-Wingman/godot-wingman/main/install/install.sh | sh
```

Komut en yeni sürümü indirir, kontrol eder ve bilgisayarında bulduğu AI uygulamalarına ekler. Sonra AI uygulamanı yeniden başlat ve örneğin şunu yaz: *"C:/games/my-game içindeki Godot projemi aç ve ana sahneyi göster."*

Ayrıntılar için [İngilizce README](README.md) ve [kurulum rehberi](docs/INSTALL.md).

<p align="center">
  <img src="docs/images/gameplay.gif" alt="A game played through Godot Wingman: the player crosses a town square, talks to a merchant and fells trees in a forest" width="640">
</p>

## Kısaca

- Değişiklikler açık editörde yapılır ve Godot'nun geri alma geçmişine girer, Ctrl+Z ile geri alınır.
- AI editörü, 2D/3D görünümü ve çalışan oyunu görür.
- Oyunu gerçek input ile oynar: tuşu basılı tutma, zamanlama, kare kare ilerletme, "şu olana kadar bekle".
- Kurulu Godot sürümünün kendi dokümantasyonunu ve GDExtension sınıflarını okur.
- Godot Wingman paneli (Denetçi'nin yanındaki bir sekme) AI'ın yaptığı her değişikliği listeler; script, sahne, kaynak ve ayarları istediğin adımdan önceki haline döndürebilir.
- Checkpoint'ler, oyunlardaki kayıtlar gibi: bir şeyler değiştikçe 10 dakikada bir ve oyunu her çalıştırmadan önce kendiliğinden kaydedilir, sen ya da AI isim vererek de kaydedebilirsiniz ("Boss savaşı çalışıyor"). Godot'yu kapatsan da panelden istediğine dönersin. Dönmeden önce o anki hal de kaydedilir. Görseller, sesler ve modeller dahil değildir.
- AI'ın her değişikliği paneldeki sohbette tek satırdır. Tıklayınca eski ve yeni kodu (sahnede düğümleri) görürsün, istersen o değişiklikten öncesine dönersin.
- Sen Ctrl+Z'ye bastığında, elle bir şey değiştirdiğinde ya da panelden geri döndüğünde AI bunu bir sonraki adımında öğrenir; artık var olmayan bir hal üzerinde çalışmaya devam etmez.
- Aynı editörde çalışan AI'lar (örneğin Claude Code ve Cursor) ne değiştireceklerini birbirlerine söyleyebilir. Panelin My apps sekmesinde bir AI ile ya da hepsiyle konuşur, dosya, node ve ekran görüntüsü ekler, cevaplarını biçimli okursun. Orada seni dinlemesini istediğin AI mesajlarını hemen alır.
- **Wingman AI**: panelin içinde hazır gelen bir AI, ayrıca bir AI uygulaması gerekmez. [OpenCode](https://opencode.ai) (açık kaynak) üzerinde çalışır ve hesap istemeyen ücretsiz bir modelle başlar; istersen kendi API anahtarını kullanırsın. Bilgisayarında OpenCode yoksa, düğmeye basınca panel indirir.
- Araçlar gruplar halindedir (20 grupta 130 araç: sahne, inspector, script, animasyon, tilemap, arayüz, 3D, shader, ses, export, oyunu oynama...). AI sadece ihtiyacı olan grupları açar.

## İzin modları

| Mod | AI ne yapabilir |
|---|---|
| `full` (varsayılan) | Açık olan bütün araçları kullanır. |
| `confirm` | Serbestçe bakar. Her değişiklikten önce Godot, AI'ın ne yapmak istediğini gösterir (GDScript ise kodun tamamını), sen İzin ver ya da Reddet dersin. |
| `read-only` | Sadece bakar. Dosya değiştiren, GDScript çalıştıran, oyunu başlatan veya input gönderen araçlar gizlenir. |

Modu AI istemcisine eklerken (`--mode`) ya da Godot'da Godot Wingman panelinden seçebilirsin. Panelde bağlı her AI'ın kendi modu vardır: örneğin plan yapan AI salt okunur, kod yazan AI tam yetkili olabilir. İkisi farklıysa sıkı olan geçerlidir. Onay penceresinde bir aracı oturumun sonuna kadar serbest bırakabilirsin; böylece art arda gelen benzer değişiklikler her seferinde sormaz.

## Diller

- **GDScript**: tam destek.
- **C#**: Proje Godot'nun .NET sürümüyle açıldığında AI C# script yazıp düzenleyebilir.
- **GDExtension (Rust, C++)**: AI, eklentilerinin eklediği sınıfları, özellikleriyle, metotlarıyla ve sinyalleriyle görür.

Ana uçtan uca testler bir GDScript projesiyle yapılıyor. Her gece ve her sürümden önce ayrıca bir C# projesi (Godot .NET 4.7.2: C# script yazılır, `dotnet build` ile derlenir, node'a eklenir, oyunda çalışır) ve godot-rust ile Rust'ta yazılmış bir GDExtension (sınıfı dokümante edilir, sahneye eklenir, düzenlenir, oyunda çağrılır) test edilir.

## Gizlilik

Godot Wingman senin bilgisayarında çalışır: hesap yok, bulut yok. Gönderebileceği tek şey **anonim kullanım sayılarıdır, o da yalnızca Godot içinde bir kez evet dersen**: hangi araçların kaç kez çalıştığı ve ne tür hatalar verdiği. Projen, dosyaların ve yazdıkların asla gönderilmez. [Tam olarak ne gönderiliyor](docs/TELEMETRY.md).

Yeni sürümleri haber vermek için günde en fazla bir kez GitHub'dan Godot Wingman sürüm listesini indirir; tarayıcıda sürümler sayfasını açmak gibidir, hiçbir şey gönderilmez. `--no-update-check` ile kapatılır. Yeni sürüm çıkınca AI sana söyler, istersen kurar; ya da `godot-wingman update` çalıştırırsın. Projendeki addon programdan eskiyse AI açık sahnelerini ve scriptlerini kaydeder, addon'u günceller, Godot'yu yeniden başlatır ve tekrar bağlanır.

AI istemcin ise ayrı bir konu: AI'ın Godot Wingman üzerinden okuduğu her şey (kod, sahneler, ekran görüntüleri, hatalar) kullandığın AI modeline, o sağlayıcının kurallarıyla gider. Her şeyin bilgisayarında kalması için modelin de kendi bilgisayarında çalışması gerekir.

Godot 4.5 veya üstü gerekir. Her değişiklik Godot 4.5.2, 4.6.3, 4.7.2 ve 4.8 ile test edilir.

## Lisans

[GNU AGPL-3.0](LICENSE). Kullanabilir, inceleyebilir, değiştirebilir, paylaşabilirsin. Değiştirilmiş bir sürümü dağıtır veya internet üzerinden sunarsan kaynak kodunu aynı lisansla paylaşmak zorundasın.

**Godot Wingman ile yaptığın oyunlar bu lisanstan etkilenmez.** Addon sadece editörde çalışır, export edilen oyuna girmez; oyununu istediğin lisansla satabilirsin.

- **AI'ın yazdığı kod AGPL mi olur?** Hayır. AGPL sadece Godot Wingman'in kendi dosyalarını (sunucu ve `addons/godot_wingman` klasörü) kapsar. Projende yaptıkların senindir.
- **İşte, bir şirkette kullanabilir miyim?** Evet. Kullanmak seni hiçbir şeyi paylaşmaya zorlamaz.
- **Ne zaman kaynak kodu paylaşmam gerekir?** Sadece Godot Wingman'in kendisini (değiştirilmiş ya da değil) başkalarına verirsen veya değiştirilmiş bir sürümü internet üzerinden kullandırırsan.

Bu bir özettir, hukuki tavsiye değildir; geçerli olan [lisans metnidir](LICENSE).
