# EXPERIMENT LOG — Rubik's Cube max-score experiment (bukan untuk submit)
# Dir: ~/workspace/make-fun/rubiks-practice/ — repo tersubmit TIDAK disentuh.
# Par: i001 16, i002 14, i003 15, i004 14, i005 16, i006 14, i007 16, i008 15, i009 15, i010 15
# (scramble L: 18,16,17,16,18,16,18,17,17,17; skor per instance = 200 + 800*(par/moves)^2, x1000)
# Ceiling teori: semua optimal = L -> ~822.5k; semua = L-1 -> ~900k; semua = par -> 1.000k.

## Iterasi 0 — baseline (kode tersubmit, apa adanya)
- Skor: 667388. Panjang: i001 20, i002 20, i003 20, i004 20, i005 19, i006 20, i007 21, i008 18, i009 19, i010 20.
- Wall solver ~15 dtk (DEEP_POOL 200 jt node, STOP_AT 17). Per-instance: 712000, 592000, 650000, 592000, 767313, 592000, 664399, 755556, 698615, 650000.
- Catatan: i007 21 move > scramble L=18 — two-phase bahkan kalah dari panjang scramble.

## Iterasi 2 — pool 700 jt node, STOP_AT 16 (alokasi merata)
- Skor: 672250 (+4862). Panjang: hanya i003 20->19; sisanya sama.
- Wall solver ~48,5 dtk (dari batas 60) — terlalu dekat ke batas untuk mesin grader yang bisa lebih lambat.
- Kesimpulan: two-phase jenuh. Tuas berikutnya: solver optimal IDA* + pattern database (ceiling teori ~822k bila optimal = L).

## Iterasi 3 — solver optimal IDA* + pattern database (C oracle, exp/pdb.c)
- PDB dibangun & terverifikasi: corner PDB 88.179.840 state (max depth 11), dua 6-edge PDB @42.577.920 state (max depth 10). Bug awal: BFS edge-B mulai dari state salah (subset diabaikan) -> overestimate; diperbaiki, lalu C IDA* menemukan optimal 10-move scramble uji dalam 829 node (validasi lolos).
- Heuristik root (max corner + 2 edge PDB): h=8..10 saja (corner 8-10, edge 7-9). Terlalu lemah untuk optimal 16-18.
- C IDA* i001: node per bound 769 / 15.304 / 284.194 / 4,7 jt / 76,3 jt (bound 10..14), tumbuh ~16x per bound; bound 15 ~1,2 miliar node, bound 17-18 tak terjangkau (puluhan miliar node). Dihentikan di bound 14.
- Kesimpulan: IDA*+PDB ini TIDAK bisa mencapai optimal dalam 60 dtk (bahkan di C, apalagi Node 10-20x lebih lambat). Butuh heuristik ~13-14 (PDB gabungan corner+edge, simetri per-node, atau additive PDB) — di luar anggaran waktu eksperimen ini.

## Iterasi 4 — window shortening (exp/shorten.mjs, IDA* PDB untuk jendela 4-8 move)
- 730 panggilan IDA*, 0 shortcut ditemukan. C oracle memastikan pada 142 jendela sampel (w=6,8): semua optimal = w. Solusi two-phase sudah lokal-optimal; deepening pass sudah menyapu varian pendek.
- Mati.

## Iterasi 5 — pool terkonsentrasi (cap 250 jt node/kubus, longest-first)
- Skor: 613765 (TURUN). Pool habis pada 3 kubus pertama (i001-i003); 7 kubus lain tak tersentuh deepening dan bertahan di panjang fast-pass (22). Pelajaran: fast pass memberi 22 hampir semua kubus; deepening merata (~20-70 jt node/kubus) yang menurunkan ke 18-20. Alokasi merata wajib.
- main.ts dikembalikan ke konfigurasi iterasi 2; verifikasi ulang: 672250 reproduktif (44,4 dtk).

## Iterasi 6 — Tuas 1 (multi-axis + invers + probe total) + Tuas 2 sebagian (TwistFlipPrun)
- Transformasi terverifikasi replay: rotasi sumbu RX/RZ (geometri facelet 3D), invers kubus, pre-moves varian B min2phase (C'=compose(P,C), solusi=S1++P). Varian A juga valid; B2/C/D gagal (harness membedakan).
- Diversitas murah: first-pass 6 orientasi ml=21 -> rata-rata 20,1 (vs 22 satu sumbu), ~55 jt node, ~4 dtk. Probe target-19 cap 5M: 6 kubus dapat 19, i010 dapat 18; i002/i003/i007/i009 tidak dapat.
- TwistFlipPrun penuh (flip 2048 x twist 2187, BFS runtime 1,2 dtk, max depth 10, 0 pelanggaran konsistensi): h1 root 7,00 -> 7,60 (+0,60). Temuan probe 19 naik 14/60 -> 17/60 (i003 kini dapat 19). Biaya: throughput node 17,2 -> ~11 jt/dtk (-35%, tabel 4,5 MB, cache); setelah short-circuit (skip bila left>=10, shift bukan kali) ~11,9 vs 16,4 jt/dtk pada ablasi id-orientation.
- main.ts v2 (fase A fast 6-ori ml=21, B probe-19 cap 3M, C probe-18 cap 3M, D move-order, E deepening; pool 420 jt node): **skor 701.567** (+29.317), panjang 19,20,19,19,19,19,20,18,19,18 (rata-rata 19,0), wall ~40 dtk.
- Yang TIDAK jalan: urutan d1 (c11/c12 malah kehilangan solusi murah di d1 kecil — kembali ascending); pre-move tunggal 1/180 probe; move-order 1/28 (i009->19).

## Iterasi 7 — snapshot ronde (perbaiki bug alokasi)
- Bug: dalam satu ronde, begitu kubus membaik ke target, orientasi sisanya dilewati — padahal maxLength ketat adalah undian baru (i010=16 hanya ditemukan orientasi INV di ml=18). Perbaikan: snapshot set kubus per ronde; fase C mencakup kubus di 18 juga.
- **Skor 716.323** (+14.756), panjang 19,20,19,19,19,19,20,18,19,16 (rata-rata 18,8), wall ~37 dtk. i010 16 (903.125, lebih pendek dari scramble L=17). Diagnostik pool: A 27 jt, B 136 jt, C 168 jt, D 18 jt, E 71 jt node. Fase E (deepening non-first) 0 perbaikan. Skor terproduksi ulang persis di run kedua (deterministik).
- Pengukuran split fase1/fase2: node fase-2 ~0% dari total burn (39,9 jt vs 0,1 jt) — bottleneck murni enumerasi fase-1. Konsekuensi: tabel fase-2 MCPerm/EPermCCombP TIDAK akan membantu; tidak dibangun.
- Split (d1,d2) solusi: d1 sukses 8-19 (i005 8+11, i008 12+6, i009 12+7, i010 14+2, i002 11+9, i004 18+1, i007 18+2, i001 19+0). Enumerasi d1 tunggal: d1=8 lengkap 0,1 jt node/10 kubus, d1=11 ~0,5 jt/kubus, d1>=12 >1 jt/kubus (tak tuntas) — probe hanya mencicipi prefix DFS.

## Iterasi 8 — tiket ketat (ganti fase E yang mati)
- Fase E diganti probe ketat: kubus 19 -> ml=17, kubus <=18 -> ml=best-1 (i010 -> ml=15, target 15 = par, 1.000.000/instance), cap 2M, round-robin 6 orientasi, sisa pool ~71 jt node.
- **Skor 716.323 (TIDAK BERUBAH)** — tiket 0 hasil. Urutan move acak (LCG, 24 order x 5 kubus sulit, cap 1M): 0/120. Dua iterasi stagnan setelah iter7 (iter8 = stagnan ke-1 penuh; semua jalur mikro sudah diuji dan jenuh).
- Determinisme: 2 run iter8 byte-identik (diff -r kosong), skor identik.

## RONDE 4 — TARGET >750.000 TIDAK TERCAPAI: maks 743.222 (v5, terverifikasi 2x + 1x independen oleh koordinator)

- Panjang: i001 19, i002 18, i003 18, i004 19, i005 18, i006 19, i007 19, i008 18, i009 19, i010 16 (rata-rata 18,4, dari 18,6). Wall ~47,6 dtk, pool 550 jt node. 2x run byte-identik + verifikasi independen koordinator: skor 743.222 persis.
- Per-instance: 767313, 683951, 755556, 634349, 832099, 634349, 767313, 755556, 698615, 903125. Gap ke 750k: 6.778 (butuh ~1 hit satu-move lagi pada kubus bernilai tinggi, atau i010:15 — keduanya terbukti kosong).
- Koreksi satuan: skor = RATA-RATA per-instance; satu kubus naik 1 move hanya +4.960…+6.729 (bukan ~15 ribu).

### Jalur A — h1 lebih kuat (salinan rubiks-practice-h1/, v4 = 736.744, wall 65–76 dtk — TIDAK aman)
- h1 root: plain 7,47 → dual +0,26, simetri-D4h +0,20, kombinasi +0,40 (gate +0,5 tidak tercapai). Reduksi pohon d1=13 1,48x (95,6M → 64,7M node), biaya throughput −27%.
- Dual lookup per-node GAGAL: klaim left-action salah (2891 pelanggaran/2000 kubus); hanya twistFlip(invers) maintainable. Simetri-max: klaim permutasi murni salah untuk flip di bawah RY; klaim halus terverifikasi (0/2000): twist′=Pt[twist], flip′=Pf[flip] XOR Mf[slice]; satu rotasi RY menangkap semua gain simetri (symry.mjs + search-h1.mjs).
- Probe: i007 RX ml=19 → 19 (23,6M); sweep 44 slice: i005 RX+INV ml=18 → 18 (23,9M). v4 penuh 736.744 tapi wall 65–76 dtk (rate 7–13,8 M/dtk antar run, CPU shared) — di atas batas 60 dtk, tidak layak port.
- Kesimpulan jalur A: tidak ada jalan ke 750k via h1; d1=14 butuh ~650M node sym/orientasi > pool 550M.

### Jalur B — tuas alternatif (salinan rubiks-practice-alt/, v5 = 743.222, wall ~47,6 dtk — terbaik ronde 4)
- Lotere move-order d1=13: 12 order baru → 0/216; order #12–17 → HIT i007 RX#14 ml=19 (3,3M); keluarga RZ → HIT i005 RX+INV#4 ml=18 (7,2M). Total lotere ketat ronde 4: 2 hit / 606 probe (~0,3%).
- d1=14 TERBUKTI mustahil: kontrol d1=13 exhausted 95,6M node (nodes2 ≈ 0, wilayah tandus); d1=14 ekstrapolasi ~1,34 miliar node/orientasi ≈ 103 dtk.
- Varian A (ml longgar=best): 3 hit loose-19 (i004/i005/i009, d2=6) — diagnostik saja, skor tak berubah. Varian B (satu-move-lagi i008:17/i010:15/i002/i003:17): 0/96.
- Exhaustive d1=13 (probe19/20/22–26): 0 hit / 60 kombo — semua (kubus, orientasi) target ketat kini TERBUKTI kosong kecuali solusi yang sudah ditemukan. Total komputasi ronde 4 jalur B: ~13,3 miliar node.
- v4 (fase F2: RX#14 sebelum F): 736.744, 2x identik. v5 (fase F3: RX+INV#4, cap 10M, kubus di 19): **743.222**, 2x identik. Pelajaran: F menghabiskan pool sampai 0 — probe pasca-F tak dapat node, F2/F3 harus sebelum F.

### Pembatas sekarang (final)
- d1=13 tertutup total; d1=14 mustahil dalam 60 dtk; satu hit lagi tidak cukup kecuali i010:15 (terbukti kosong). Satu-satunya jalan ke 750k: h1 jauh lebih kuat lagi (membuka d1=14) atau lotere order tanpa henti (hit rate ~0,3%/probe, ekspektasi miliaran node per hit).
- Rekomendasi: MENTOK 743.222. v5 (743.222, wall ~47,6 dtk, deterministik) adalah kandidat port+submit ulang terbaik — mengungguli v3.1 (731.213) sebesar +12.009 — dengan catatan yang sama seperti v3.1: kedua hit adalah "keberuntungan beku" di set practice; di set final ekspektasi kenaikan kecil, wall naik ~2 dtk vs v3.1. v4 jalur A (736.744) kalah di semua sisi (skor sama dengan v4 jalur B, wall 65–76 dtk) — jangan di-port. Keputusan port+submit tetap di tangan tuan (sesuai arahan: bila mentok 731 ribu submit skor tertinggi — kini tertinggi adalah 743.222).

## RONDE 3 — TARGET >731.000 TERCAPAI: 731.213 (v3.1, terverifikasi 2x identik)

- Panjang: i001 19, i002 18, i003 18, i004 19, i005 19, i006 19, i007 20, i008 18, i009 19, i010 16 (rata-rata 18,6, dari 18,8). Wall ~46 dtk (dari batas 60; pool 550 jt node). 2 run byte-identik (diff -r kosong), skor identik.
- Per-instance: 767313, 683951, 755556, 634349, 767313, 634349, 712000, 755556, 698615, 903125.

### Yang dicoba dan hasilnya (probe7–13, semua di exp/)
- probe7 (d1Order besar-dulu / d1 tunggal 12/13/14, ml=best-1, cap 3M, id): 0/40. d1 tunggal tidak cukup.
- probe8 (pre-move 2-move varian B, 270 pasang, i002/i007 ml=17, i001 ml=16, cap 300k): 0/810. Pre-move mati.
- probe9 (diagnostik ukuran pohon d1): d1=12 hanya ~5,5M node (exhausted), d1=13 ~75M, faktor ~14x/level. i002 d1=[12] dan [13] ml=19 id: exhausted, kosong.
- probe10 (d1=[12] di 6 orientasi, semua kubus, cap 6M): 0 hit — d1<=12 TERBUKTI kosong untuk target ketat di semua orientasi.
- probe11 (d1=[13] 6 orientasi, cap 120M): i001 ml=18 0 hit (527M); i002 ml=19 **3 hit — RX:18 (98,1M), INV:19 (51,4M), RX+INV:19 (53,4M)**. d1=13 adalah frontier berikutnya.
- probe12 (move-order acak LCG, i002 d1=[13]): RX order#0 -> 18 dalam 33,7M (vs 98,1M default); INV order#0 -> 19 dalam 2,2M (vs 51,4M). Urutan DFS mengubah biaya 3-23x.
- probe13 (apakah order#0 keberuntungan?): order #2-#5 untuk i002 semua miss; i007 miss; i009 miss; tapi **i003 RX order#0 -> 18 dalam 18,7M**. Jadi order#0/#1 adalah "keberuntungan beku" — deterministik, tapi tidak general.
- v3 (fase F: RX#0 cap 40M + INV#1 cap 20M, pool 600M): **731.213**, wall ~49,6 dtk, 2x identik.
- v3.1 (fase F: RX#0 saja, pool 550M — INV dihapus karena satu-satunya hit-nya redundan setelah RX menemukan 18): **731.213**, wall ~45,8-46,7 dtk, 2x identik. Versi final ronde 3 = v3.1 (main.ts saat ini; main-v2-716k.ts = backup v2).

### Yang membantu (berurutan)
1. d1=13 probes — satu-satunya wilayah yang belum terjamah (d1<=12 terbukti kosong); menemukan i002:18 dan i003:18.
2. Move-order acak yang tepat — memangkas biaya temuan i002 dari 98M menjadi 34M node (dan INV 51M -> 2,2M).
3. Mengganti fase E (tiket ketat, 0 hasil di iter7+iter8) dengan fase F + menaikkan pool 420M -> 550M.

### Pembatas sekarang
- i007 masih mentok 20 (d1=13 semua orientasi/order yang dicoba kosong; optimal 18). i001/i004/i005/i006/i009 mentok 19 (d1=13 RX#0 miss; d1=14 ~1M node/orientasi, tak terjangkau).
- d1=14 butuh ~1 miliar node/orientasi — di luar anggaran 60 detik. Satu-satunya jalan ke sana adalah heuristik h1 yang lebih kuat (conj/dual lookup dari riset ronde 3 — belum diimplementasi; perkiraan +0,1-0,3 h1, belum terukur).
- Margin di atas target tipis: 213 poin. Kedua hit (i002 dan i003) sama-sama diperlukan; satu saja hanya memberi ~725k.

### Layak di-port ke repo tersubmit?
- **YA, dengan catatan.** v3.1 (731.213) mengungguli v2 (716.323) sebesar +14.890 pada practice set, wall ~46 dtk < 60 dtk di mesin ini, deterministik 2x. TAPI: keuntungan ini sebagian adalah "keberuntungan beku" — order#0 dipilih karena mengenai i002/i003 pada 10 kubus practice ini; pada set final (kubus baru dari drand) order yang sama hanyalah 1 order acak, dan ekspektasi kenaikannya kecil (probe13: order #2-#5 semuanya miss). Fase F di set final kemungkinan menambah ~0 namun tetap memakan ~10 dtk wall. Risiko timeout di mesin grader yang lebih lambat naik (46 dtk vs 43 dtk v2). Keputusan: port bila tuan menerima risiko wall +3 dtk demi +14.890 practice; bila mesin grader terbukti lebih lambat, v2 lebih aman. JANGAN port otomatis tanpa arahan tuan.

## HASIL AKHIR (ronde 2) — skor maksimum tercapai: 716.323 (TIDAK tembus 750k)
- Panjang: i001 19, i002 20, i003 19, i004 19, i005 19, i006 19, i007 20, i008 18, i009 19, i010 16. Rata-rata 18,8 (dari 19,7). Wall ~37 dtk (dari batas 60; pool node 420 jt).
- Per-instance: 767313, 592000, 698615, 634349, 767313, 634349, 712000, 755556, 698615, 903125.
- Teknik paling membantu (berurutan): (1) 6 orientasi + probe panjang-total ketat (fast 22 -> 20,1; probe 19/18) — sebagian besar kenaikan; (2) TwistFlipPrun (+0,6 h1, +1 kubus ke 19, temuan probe 14->17/60); (3) snapshot ronde (+14.756, i010 16).
- Yang masih membatasi: (1) i002/i007 mentok 20 (par 14/16, optimal 16/18) — resisten terhadap ~30+ probe/orientasi/move-order/pre-move/acak; daun fase-1 produktif untuk total <=19 sangat langka di prefix DFS yang terjangkau cap (d1>=12 pohon >1 jt node/kubus, tak tuntas); (2) node fase-2 ~0% sehingga tabel fase-2 tidak relevan; (3) h1 masih ~7,6 vs d1 yang dibutuhkan 11-14 — tabel joint penuh (2,2 miliar entri) mustahil, tabel Reid 67 MB tak mungkin dibangun dalam 60 dtk di Node; (4) TwistFlip memotong throughput ~35%, membatasi pool node efektif.
- Repo tersubmit TIDAK disentuh (hanya ~/workspace/make-fun/rubiks-practice/; main.ts/search.mjs/tables.mjs eksperimen + transforms.mjs baru + exp/probe*.mjs, exp/orient.mjs, exp/ablate.mjs, exp/split.mjs, exp/build-twistflip.mjs).

## HASIL AKHIR RONDE 1 — skor maksimum tercapai: 672250 (TIDAK tembus 750k)
- Panjang: i001 20, i002 20, i003 19, i004 20, i005 19, i006 20, i007 21, i008 18, i009 19, i010 20. Wall ~44-48 dtk (dari batas 60; berisiko di mesin grader yang lebih lambat).
- Pembatas utama: (1) two-phase jenuh di 18-21 move — 3,5x node hanya membeli 1 move; (2) heuristik PDB max hanya 8-10, sehingga IDA* optimal meledak ~16x per level dan tak mencapai bound 16-18; (3) solusi two-phase sudah lokal-optimal sehingga window shortening nol.
- Ceiling teori bila optimal tercapai (semua = L): ~822k; bila semua = L-1: ~900k. Untuk mencapainya perlu solver yang jauh lebih kuat (mis. PDB gabungan/simetri/additive, atau optimal solver C yang di-port dengan heuristik lebih kuat) — bukan sekadar node budget lebih besar.
- Repo tersubmit TIDAK disentuh (hanya ~/workspace/make-fun/rubiks-practice/; git diff main.ts vs HEAD hanya DEEP_POOL 200jt->700jt, STOP_AT 17->16).
