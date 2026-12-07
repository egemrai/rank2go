# Rank2Go production hazırlığı

Bu belge tek VPS'te çalışan RateEight'in yanına Rank2Go kurulması içindir.
Repo hazırlığı canlıya alma anlamına gelmez. Aşağıdaki VPS adımları sırayla,
RateEight tarafındaki repo değişikliğiyle birlikte uygulanmalıdır.

## Bu hazırlıkta doğrulananlar ve kalan iş

7 Aralık 2026 tarihinde yerel Docker'da backend ve frontend production image'ları
başarıyla oluşturuldu. Backend için bcrypt ve runtime modülleri, root olmayan
kullanıcı ve image'a ortam dosyası girmemesi kontrol edildi. Frontend için Nginx
sözdizimi, `/healthz`, SPA alt sayfa yenilemesi, HTML/static cache başlıkları,
eksik static dosyanın 404 olması ve bundle'daki production adresi kontrol edildi.
Backend TypeScript, değişen uygulama dosyasının ESLint ve Compose config kontrolleri geçti.
Frontend derlemesi mevcut kullanılmayan değişken/hook bağımlılığı uyarılarıyla tamamlandı.
VPS'e bağlanılmadı; API/worker gerçek MongoDB'ye karşı başlatılmadı.

İlk backend production kontrolünde `npm audit --omit=dev` toplam 34 bulgu
raporladı: 3 kritik, 10 yüksek, 19 orta, 2 düşük. Ardından aşağıda açıklanan
bağımlılık düzeltmeleri uygulandı. Güncellenen lock dosyasının ve yeniden derlenen
backend image'ının production bağımlılıklarında **0 bilinen npm audit bulgusu** var.
Bu sonuç 7 Aralık 2026 tarihindeki npm raporudur; uygulamanın bütün güvenlik
özelliklerinin veya bütün kullanıcı akışlarının sınandığı anlamına gelmez.

Backend geliştirme araçlarının da dahil olduğu kurulumda 10 bulgu kalıyor
(2 düşük, 7 orta, 1 yüksek). Bunlar son backend image'ından `npm prune --omit=dev`
ile çıkarılan geliştirme bağımlılıklarına ait; production raporuyla karıştırılmamalı.
Frontend build bağımlılıklarında da npm audit uyarıları var; son frontend image'ı
Node paketlerini değil yalnızca Nginx ve derlenmiş dosyaları içerir. Bu, tarayıcıya
giden bağımlılıkların ayrıca değerlendirilmesi gereğini ortadan kaldırmaz.

## Backend bağımlılık düzeltmeleri: ne değişti, neden değişti?

Önce `package.json` içindeki mevcut sürüm aralıkları korunarak güvenlik düzeltmeleri
`backend/package-lock.json` içine işlendi:

```bash
npm --prefix backend audit --omit=dev
npm --prefix backend audit fix --package-lock-only --ignore-scripts
```

`--prefix backend` komutun backend paketinde çalışmasını sağlar.
`--package-lock-only`, yerel `node_modules` klasörünü değiştirmeden kilit dosyasını
günceller. `--ignore-scripts`, bu çözümleme adımında paketlerin kurulum script'lerini
çalıştırmaz. Sonraki Docker build içindeki `npm ci` ise güncel kilit dosyasındaki
sürümleri gerçekten kurar. `--force` kullanılmadı.

Öne çıkan doğrudan bağımlılıkların kilitlenen sürümleri:

| Paket | Önce | Sonra |
| --- | --- | --- |
| `express` | 4.21.1 | 4.22.3 |
| `express-session` | 1.18.1 | 1.19.0 |
| `mongoose` | 8.7.2 | 8.24.12 |
| `mongodb` | 6.12.0 | 6.20.0 |
| `bullmq` | 5.67.2 | 5.81.6 |
| `@sentry/node` | 10.32.1 | 10.78.0 |
| `morgan` | 1.10.0 | 1.12.1 |
| `bcrypt` | 5.1.1 | 6.0.0 |

İlk adım production bulgularını 34'ten 5'e düşürdü. Kalan zincir
`bcrypt 5 → @mapbox/node-pre-gyp → tar/rimraf/glob` üzerinden geliyordu.
Bcrypt 6 eski `node-pre-gyp` zincirini kaldırdığı için yalnızca bu doğrudan
bağımlılığın aralığı `backend/package.json` içinde `^5.1.1` yerine `^6.0.0` yapıldı:

```bash
npm --prefix backend install bcrypt@^6.0.0 --package-lock-only --ignore-scripts
npm --prefix backend audit --package-lock-only --omit=dev
```

Sonuç 0 production bulgusu. Bcrypt 6 Node 18 ve üstünü gerektiriyor; production
image'ının Node 24 sürümü bu gereksinimi karşılıyor. Controller'lardaki `hash` ve
`compare` çağrıları, hash maliyeti, kabul edilen şifre/username kuralları ve mevcut
veritabanı kayıtları değiştirilmedi. Mevcut şifre hash'lerinin topluca yeniden
yazılması gerekmiyor.

Güncel Mongoose tipleri, `backend/src/controllers/offersC.ts` içindeki tek ilan
sorgusunda daha açık sonuç tipi gerektirdi. Önceki satır:

```ts
const offer = await SelectedModel.findById(_id).lean().exec() as GetOfferTest
```

Yeni satır:

```ts
const offer = await SelectedModel.findById(_id).lean<GetOfferTest | null>().exec()
```

Model, filtre, `lean()` davranışı ve dönen JSON değişmedi. Sonuç tipinin ilan veya
`null` olabileceği Mongoose sorgusuna belirtildi; aşağıdaki mevcut `if (!offer)`
kontrolü korunuyor. Yeni bağımlılıklarla Docker içindeki TypeScript build'i ve
değişen controller'ın ESLint kontrolü geçti.

Güncellenen image, dış ağı kapalı geçici container'da gerçek veriler kullanılmadan
sınandı. Önceki bcrypt 5 image'ında oluşturulan 8 örnek `$2a$`/`$2b$` hash'i bcrypt 6
ile doğrulandı; yanlış şifreler reddedildi. Örnekler ASCII, Unicode, kısa eski şifre
ve 72 byte sınırını kapsıyor. Yeni hash üretimi, production modüllerinin yüklenmesi,
Mongoose model doğrulaması, mevcut şifre kuralları ve mail payload'ının
AES-GCM ile şifrelenip çözülmesi de kontrol edildi. Bozulmuş mail payload'ı
reddedildi. Image'ın root olmayan kullanıcıyla çalıştığı, gerçek ortam dosyaları,
`tar`, `node-pre-gyp` ve TypeScript geliştirme paketini içermediği doğrulandı.
API/worker başlatılmadı, Atlas bağlantısı ve canlı login/mail teslimi bu testin
kapsamında değil; HTTPS kurulumundan sonra ayrıca doğrulanacak.

Yerel backend `node_modules` klasörü bu komutlarla yenilenmedi. İleride yerel
backend çalıştırılacaksa `npm --prefix backend ci` ile lock dosyasına eşitlenmeli;
Docker backend/worker için yeniden build aynı işi image içinde yapar.

## Yerleşim

```text
İnternet :80/:443
  └─ Mevcut RateEight Nginx
       ├─ rateeight.com → mevcut RateEight servisleri
       └─ rank2go.com   → rank2go-edge ağı
                          ├─ /               → rank2go-frontend:80
                          ├─ /api/           → rank2go-backend:5000
                          └─ /socket.io/     → rank2go-backend:5000

Rank2Go app ağı: rank2go-backend + offer-worker + Redis + Elasticsearch
```

Production dosyası `docker-compose.yml`, proje adı `rank2go-production`.
Geliştirme dosyası `docker-compose.dev.yml` değişmedi.

Rank2Go hiçbir host portunu yayınlamaz. Frontend ve backend `rank2go-edge`
adlı harici bridge ağına katılır. Redis, Elasticsearch ve worker bu ağa katılmaz.
`app` ağı yalnızca Rank2Go servislerine aittir; Atlas ve Resend erişimi için
bu ağın dışarı çıkışı açıktır.

Ortak ağdaki servis adları özellikle `rank2go-frontend` ve `rank2go-backend`.
RateEight Nginx'in mevcut `frontend:3000` adresi böylece Rank2Go frontend'iyle
DNS üzerinden karışmaz. Rank2Go, `rateeight-production_default` ağına katılmaz.

Eski bağımsız `infra/conf.d/default.conf` ve production Compose içindeki dış
Nginx servisi kaldırıldı. TLS ve alan adı yönlendirmesinin sahibi RateEight
reposundaki `infra/nginx/https.conf` olacak. Frontend image'ının içindeki Nginx
yalnızca React dosyalarını sunar; host 80/443 portlarını kullanmaz.

## Başlangıç kaynak sınırları

| Servis | Container RAM üst sınırı | İç ayar |
| --- | --- | --- |
| Elasticsearch | 2 GiB | Java heap: 1 GiB |
| Backend | 512 MiB | Node old-space: 384 MiB |
| Offer worker | 384 MiB | Node old-space: 256 MiB |
| Redis | 512 MiB | Veri belleği: 256 MiB, `noeviction` |
| Frontend | 128 MiB | Statik dosya sunucusu |

Üst sınırlar toplamı 3.5 GiB. Bunlar başlangıçta ayrılan RAM değildir; servisler
ihtiyaçları kadar kullanır. RateEight'in de kullanımı artabileceğinden bu ilk
ayar gerçek trafik altında `docker stats` ile izlenerek değiştirilmelidir.
Heap sınırları container'ın toplam belleği değildir.

Redis AOF kullanır. `noeviction`, bellek dolduğunda kuyruk/rate limit anahtarlarını
kendiliğinden silmek yerine yeni yazmaları reddeder; doluluk izlenmelidir.
Elasticsearch tek node çalışır, uygulamanın mevcut istemcisiyle uyumlu 8.x
sürümündedir. Kimlik doğrulaması kapalı olduğundan yalnızca Rank2Go app ağında
tutulur, portları hosta veya ortak edge ağına açılmaz. Tek VPS/tek node düzeni
yüksek erişilebilirlik sağlamaz.

Production logger stdout'a yazar. Bu nedenle production'daki çalışmayan dosya
logu/Filebeat bağlantısı kaldırıldı. Docker her serviste 3 × 10 MB dönen log
tutar. Geliştirmedeki Filebeat düzeni değiştirilmedi.

## 1. VPS ön kontrolü

Bu hazırlık sırasında VPS'e komut çalıştırılmadı. Canlı kurulumda önce:

```bash
sudo docker compose version
sysctl vm.max_map_count
free -h
df -h /
sudo docker stats --no-stream
```

Elasticsearch 8.19 dokümanı `vm.max_map_count` için en az `1048576` öneriyor.
Mevcut değer düşükse VPS sistem ayarını o aşamada kalıcı olarak düzenleyeceğiz;
bu repo hazırlığı host ayarını değiştirmez.

Atlas Network Access listesinde VPS IPv4 adresi `57.131.158.71/32` bulunmalı.
MongoDB kullanıcısı hedef Rank2Go veritabanına yetkili olmalı. Uygulamadaki
transaction işlemleri için Atlas replica set bağlantısı kullanılmalı.

## 2. Ortak ağı oluşturma ve güvenilen proxy

VPS'te ağın mevcut olup olmadığını kontrol et:

```bash
sudo docker network ls --filter name=rank2go-edge
```

Yoksa bir defa oluştur:

```bash
sudo docker network create rank2go-edge
```

Docker'ın seçtiği gerçek subnet'i öğren:

```bash
sudo docker network inspect rank2go-edge --format '{{range .IPAM.Config}}{{println .Subnet}}{{end}}'
```

Çıkan IPv4 CIDR değerini `backend/.env.prod` içinde `TRUST_PROXY` yap.
Rastgele bir subnet yazma ve `TRUST_PROXY=1` kullanma: mevcut kod bu değeri
Express'e string olarak geçiriyor. Yalnızca güvenilen dış Nginx ve Rank2Go'nun
iki web servisi edge ağına katılmalı. Nginx `X-Forwarded-For` değerini istemciden
gelen başlıkla birleştirmek yerine `$remote_addr` ile yeniden yazmalı.

## 3. Production ortam dosyası

`backend/.env.prod` dosyasının içeriği kurulum sırasında sohbet üzerinden
verilecek ve dosyayı kullanıcı VPS'te oluşturacak. Repoda örnek ortam dosyası
tutulmaz. Repo kökünde dosyayı düzenlemek için:

```bash
nano backend/.env.prod
```

Dosyayı kaydettikten sonra ayrı olarak:

```bash
chmod 600 backend/.env.prod
```

Gerçek `.env.prod` Git tarafından yok sayılır. Var olan değerleri koru ve
sohbette verilen yer tutucuları gerçek değerlerle doldur:

- `MONGO_CONNECTION_STRING`: gerçek Atlas bağlantısı ve hedef veritabanı.
- `SESSION_SECRET`: kalıcı, rastgele üretilmiş oturum anahtarı.
- `RESEND_API_KEY`: Rank2Go production gönderim anahtarı.
- `MAIL_FROM`: Resend'de doğrulanmış `rank2go.com` alanından gönderici.
- `ACCOUNT_MAIL_ENCRYPTION_KEY`: tam 64 hex karakter; e-posta kuyruğu şifreleme anahtarı.
- `REDIS_PASSWORD`: 64 hex karakter; URL içinde ek kodlama gerektirmeyen parola.
- `TRUST_PROXY`: önceki adımdaki gerçek edge subnet'i.

Yeni kurulumda bağımsız anahtar üretmek için aşağıdaki komutu her anahtar için
ayrı çalıştırabilirsin. Çıktıları yalnızca kendi ortam dosyana koy:

```bash
openssl rand -hex 32
```

Mevcut bir production kurulumunu güncelliyorsan anahtarları yeniden üretme.
Özellikle mail şifreleme anahtarı değişirse mevcut kuyruk kayıtları çözülemez;
session anahtarı değişirse mevcut oturumlar geçersizleşir.

Compose API ve worker için `NODE_ENV`, `PORT`, site URL'leri, Elasticsearch URL'si
ve Redis URL'sini açıkça ayarlar. Redis URL'sinin şifresi `REDIS_PASSWORD` alanından
üretilir. Compose dışında `REDIS_URL` tanımlanırsa aynı parola kullanılmalı.
Site adresleri `https://rank2go.com`.

**Her production Compose komutunda `--env-file backend/.env.prod` kullan.**
Servis içindeki `env_file`, Compose'un `${REDIS_PASSWORD}` yer değiştirmesi için
tek başına yeterli değildir. Çıktıda sırları göstermemek için `config` kontrolünü
`--quiet` ile yap:

```bash
sudo docker compose --env-file backend/.env.prod -f docker-compose.yml config --quiet
```

Bu komut YAML/interpolation kontrolüdür; Atlas, Resend veya anahtarların doğru
olduğunu sınamaz. Değiştirilmemiş örnek değerlerle kurulum başlatılmamalı.

## 4. Image'ları sırayla oluşturma

VPS belleğini aynı anda iki derlemeyle zorlamamak için repo kökünde sırayla:

```bash
sudo docker compose --env-file backend/.env.prod -f docker-compose.yml build rank2go-backend
sudo docker compose --env-file backend/.env.prod -f docker-compose.yml build rank2go-frontend
```

Worker backend ile aynı image'ı kullanır. Node 24 LTS ile derlenir; backend son
image'ında geliştirme bağımlılıkları bulunmaz ve uygulama root olmadan çalışır.
Frontend URL'si CRA derlemesine gömülür. Frontend container'ına sonradan env
vermek bu URL'yi değiştirmez; domain değişirse yeniden build gerekir.

## 5. Rank2Go servislerini başlatma

Ortam dosyası doldurulup Atlas erişimi ve ortak ağ hazır olduğunda:

```bash
sudo docker compose --env-file backend/.env.prod -f docker-compose.yml up -d --no-build --wait --wait-timeout 300
sudo docker compose --env-file backend/.env.prod -f docker-compose.yml ps
```

Redis ve Elasticsearch sağlıklı olmadan backend başlamaz. Worker da backend
sağlıklı olana kadar bekler. Backend `/healthz` Mongo bağlantısının hazır ve Redis
istemcisinin bağlı olduğunu kontrol eder; session oluşturmaz ve rate limit tüketmez.
Elasticsearch'in ayrı healthcheck'i vardır. Docker `unhealthy` durumundaki çalışan
bir container'ı otomatik yeniden başlatmaz; health durumları/loglar takip edilmelidir.

Backend başlatılması gerçek veritabanına bağlanır, index hazırlıklarını yapar ve
mail kuyruğunu işlemeye başlar. Hazırlık kontrolü için geliştirme veritabanına
karşı production stack başlatma. Frontend'in healthcheck'i dosya sunucusunu
doğrular; bütün kullanıcı akışlarının çalıştığı anlamına gelmez.

## 6. RateEight reposunda sonraki aşama

Bu değişiklikler henüz yapılmadı. RateEight reposunda Nginx servisine mevcut
`default` ağı korunarak harici `rank2go-edge` ağı eklenecek. Config'e Rank2Go için
ayrı HTTP/HTTPS server blokları eklenecek. RateEight'in mevcut blokları korunacak.

| Alan adı/yol | Hedef |
| --- | --- |
| `rank2go.com/` | `http://rank2go-frontend:80` |
| `rank2go.com/api/` | `http://rank2go-backend:5000`, `/api/` öneki korunur |
| `rank2go.com/socket.io/` | `http://rank2go-backend:5000`, WebSocket Upgrade açık |
| `www.rank2go.com` | `https://rank2go.com` adresine yönlendirme |

Backend proxy başlıkları: `Host`, `X-Real-IP`, `X-Forwarded-For: $remote_addr`,
`X-Forwarded-Proto: $scheme`. Socket rotasında ayrıca HTTP/1.1, `Upgrade` ve
`Connection` başlıkları gerekir. Docker DNS resolver'ı `127.0.0.11` ve değişkenli
`proxy_pass`, servis yeniden oluşturulunca eski IP'ye takılmayı önler.

`rank2go.com` ve `www` DNS kayıtları VPS'e yönlenecek. Önce mevcut webroot üzerinden
HTTP challenge sunulacak, sonra mevcut letsencrypt volume'unda Rank2Go sertifikası
alınacak. Sertifika oluşmadan ona referans veren HTTPS bloğu etkinleştirilmemeli.
Nginx değişiklikleri RateEight reposundan push/pull ile taşınacak; VPS'te bağımsız
bir config değişikliği bırakılmayacak. Uygulamadan önce `nginx -t` kontrolü yapılacak.

## 7. İlk indeksleme ve canlı kontrol

Yeni production Elasticsearch volume'u boş başlar. MongoDB'nin dolu olması ES'yi
kendiliğinden mevcut kayıtlarla doldurmaz. HTTPS ve admin girişi hazır olunca
`/admin/server-buttons` üzerinden sırayla `bulkIndexOffers` ve `bulkIndexUsers`
çalıştır. Bu işlem arama indekslerini MongoDB'deki mevcut verilerle doldurur;
sonraki ilan değişikliklerini offer worker işler. Yeni oyuna ait indeksleme
desteği ayrıca uygulama koduna bağlıdır.

Canlıda doğrulanacaklar: kategori/ilan araması, admin indeks sonuçları, login
cookie'sinin HTTPS altında kalması, WebSocket bağlantısı/mesaj, e-posta doğrulama,
şifre sıfırlama ve e-posta değiştirme bağlantılarının `rank2go.com` açması.
RateEight erişimini de değişiklik öncesi ve sonrası ayrıca kontrol et.

```bash
sudo docker compose --env-file backend/.env.prod -f docker-compose.yml logs --tail=100 rank2go-backend offer-worker
sudo docker stats --no-stream
```

Atlas verilerinin yedeği, Redis AOF ve ES named volume'ları farklı şeylerdir.
Named volume tek başına sunucu kaybına karşı yedek değildir. Bu projenin volume'ları
`rank2go-production_` önekiyle ayrılır; RateEight volume'ları kullanılmaz.

## Kaynaklar

- [Docker Compose ağları](https://docs.docker.com/reference/compose-file/networks/)
- [Compose ortam değişkenleri ve interpolation](https://docs.docker.com/compose/how-tos/environment-variables/variable-interpolation/)
- [Node.js desteklenen sürümleri](https://nodejs.org/en/about/previous-releases)
- [Elasticsearch 8.19 Docker production ayarları](https://www.elastic.co/guide/en/elasticsearch/reference/8.19/docker.html)
- [BullMQ production ve Redis bellek politikası](https://docs.bullmq.io/guide/going-to-production)
- [npm audit ve lock dosyasına düzeltme uygulama](https://docs.npmjs.com/cli/v11/commands/npm-audit/)
- [Bcrypt 6 sürüm değişiklikleri](https://github.com/kelektiv/node.bcrypt.js/releases/tag/v6.0.0)
