# Okey Arena Game Server

Tavla için ilk Socket.IO çevrimiçi masa prototipi.

## Çalıştırma
```sh
npm install
npm run dev
```

Varsayılan adres `http://localhost:3001`. İstemci origin değerini `CLIENT_ORIGIN` ile virgülle ayrılmış liste olarak ayarlayın. `GET /health` dağıtım sağlık kontrolü için servis durumunu ve etkin oda sayısını döndürür.

## Olaylar
- `room:create` → oda kodu, beyaz koltuk ve yeniden bağlanma anahtarı.
- `room:join` → oda koduyla siyah koltuğa katılma.
- `room:reconnect` → oda kodu + koltuk anahtarıyla koltuğu geri alma; başarılı geri alma işleminde anahtar yenilenir.
- `game:roll`, `game:move`, `game:turn-end` → sunucuda doğrulanan Tavla hamleleri.
- `game:double-offer`, `game:double-response` → katlama küpü.
- `game:next` → tamamlanan oyunun puanını sunucuda maça ekler; 5 puana ulaşılınca maç galibini belirler, aksi hâlde sonraki oyunu başlatır.
- `room:state`, `room:closed` → sunucu yayınları.

Her oyun komutu, gönderen soketin o odadaki koltuğu ve sıra bilgisi doğrulandıktan sonra uygulanır. İstemcinin gönderdiği oyun durumu kabul edilmez; zar sunucuda üretilir. Soket başına kısa zaman pencereli olay sınırı, istemci kaynaklı aşırı istekleri sınırlar.

## Testler
```sh
npm run check
npm test
```

- Güvenlik birim testleri: olay hız sınırı, token üretimi ve koltuk zaman aşımı.
- Socket.IO entegrasyon testleri: iki ayrı istemciyle oda oluşturma/katılma, dolu masa kontrolü, sıra yetkisi, sunucu zar üretimi, bağlantı kopması sonrası koltuğu geri alma ve token yenileme/eski token tekrarını reddetme.
- Entegrasyon testleri yerel geçici portta gerçek sunucu süreci başlatır; harici servis veya hesap gerektirmez.

## Mevcut sınırlar
Bu bir geliştirme prototipidir: odalar bellekte tutulur, hesap/kimlik doğrulama ve PostgreSQL kalıcılığı henüz yoktur. Yeniden bağlanma anahtarı hassastır; üretimde HTTPS, güvenli token saklama, kalıcı oda deposu, kullanıcı kimliği/yetkilendirmesi, yatay ölçekleme ve gözlemlenebilirlik eklenmeden internete açık dağıtım yapılmamalıdır. Şimdilik yalnızca Tavla oyun motoruna bağlıdır.
