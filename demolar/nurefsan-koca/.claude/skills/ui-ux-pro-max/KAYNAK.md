# Kaynak ve güvenlik notu

| | |
|---|---|
| Depo | https://github.com/nextlevelbuilder/ui-ux-pro-max-skill |
| Sürüm | v2.15.0, commit `05005b894a4aea3a95158811623df70d3e7ce00d` |
| Lisans | MIT (`LICENSE`) |
| Kurulum | 2026-12-26, yalnızca bu proje. Depodaki `.claude/skills/ui-ux-pro-max` klasörü elle kopyalandı; CLI kurucusu çalıştırılmadı |
| Fark | `scripts/tests/` alınmadı. Bu dosya ve `LICENSE` eklendi. Geri kalan aynı |

## Bakılanlar
- Betikler yalnızca Python standart kitaplığını kullanıyor. Ağ çağrısı, alt süreç, `eval`/`exec`, hook yok. Ağ kapalıyken çalıştı.
- `SKILL.md` ön bilgisi `allowed-tools` istemiyor. Metinlerde gizli karakter veya yönlendirme kalıbı bulunmadı.
- Yalnızca `--persist`, `--preview`, `--output-dir` verilirse dosya yazar.
- Bakılmayan: deponun yıldız ve bakım geçmişi (GitHub API bu oturumda kapalıydı). Aynı depodaki diğer skill'ler kurulmadı.

## Bu projede kullanım
- İkinci görüş için: `python3 .claude/skills/ui-ux-pro-max/scripts/search.py "<konu>" --domain ux`
- Renk ve yazı önerileri markayı geçersiz kılmaz. `--persist` ve `--output-dir` kullanılmaz.
- Three.js verisi 0.185.1 sürümüne göredir; güncel bilgi `cinematic-web/references/threejs.md` içinde.

## Güncelleme
Yeni sürümü ayrı klasöre indir, betiklerde `import`, `open(`, `urllib`, `subprocess` farkına bak, sonra kopyala ve bu tabloyu yenile.
