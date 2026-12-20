/** Uzbekistan: 12 viloyat, Qoraqalpog'iston Respublikasi and Toshkent shahri with their shahar/tumanlar. Entries are "Name|s" (shahar) or "Name|t" (tuman); no suffix = already a full label. */
const RAW: Record<string, string> = {
  "Toshkent shahri": "Bektemir|t,Chilonzor|t,Mirobod|t,Mirzo Ulug'bek|t,Olmazor|t,Sergeli|t,Shayxontohur|t,Uchtepa|t,Yakkasaroy|t,Yashnobod|t,Yunusobod|t,Yangihayot|t",
  "Toshkent viloyati": "Nurafshon|s,Olmaliq|s,Angren|s,Bekobod|s,Chirchiq|s,Ohangaron|s,Yangiyo'l|s,Bekobod|t,Bo'ka|t,Bo'stonliq|t,Chinoz|t,Ohangaron|t,Oqqo'rg'on|t,Parkent|t,Piskent|t,Qibray|t,Quyichirchiq|t,O'rtachirchiq|t,Yangiyo'l|t,Yuqorichirchiq|t,Zangiota|t,Toshkent|t",
  "Andijon viloyati": "Andijon|s,Xonobod|s,Andijon|t,Asaka|t,Baliqchi|t,Bo'z|t,Buloqboshi|t,Izboskan|t,Jalaquduq|t,Marhamat|t,Oltinko'l|t,Paxtaobod|t,Qo'rg'ontepa|t,Shahrixon|t,Ulug'nor|t,Xo'jaobod|t",
  "Buxoro viloyati": "Buxoro|s,Kogon|s,Buxoro|t,G'ijduvon|t,Jondor|t,Kogon|t,Olot|t,Peshku|t,Qorako'l|t,Qorovulbozor|t,Romitan|t,Shofirkon|t,Vobkent|t",
  "Farg'ona viloyati": "Farg'ona|s,Marg'ilon|s,Qo'qon|s,Quvasoy|s,Beshariq|t,Bog'dod|t,Buvayda|t,Dang'ara|t,Farg'ona|t,Furqat|t,Oltiariq|t,O'zbekiston|t,Qo'shtepa|t,Quva|t,Rishton|t,So'x|t,Toshloq|t,Uchko'prik|t,Yozyovon|t",
  "Jizzax viloyati": "Jizzax|s,Arnasoy|t,Baxmal|t,Do'stlik|t,Forish|t,G'allaorol|t,Mirzacho'l|t,Paxtakor|t,Sharof Rashidov|t,Yangiobod|t,Zafarobod|t,Zarbdor|t,Zomin|t",
  "Xorazm viloyati": "Urganch|s,Xiva|s,Bog'ot|t,Gurlan|t,Qo'shko'pir|t,Shovot|t,Tuproqqal'a|t,Urganch|t,Xazorasp|t,Xonqa|t,Yangiariq|t,Yangibozor|t",
  "Namangan viloyati": "Namangan|s,Chortoq|t,Chust|t,Davlatobod|t,Kosonsoy|t,Mingbuloq|t,Namangan|t,Norin|t,Pop|t,To'raqo'rg'on|t,Uchqo'rg'on|t,Uychi|t,Yangiqo'rg'on|t",
  "Navoiy viloyati": "Navoiy|s,Zarafshon|s,Karmana|t,Konimex|t,Navbahor|t,Nurota|t,Qiziltepa|t,Tomdi|t,Uchquduq|t,Xatirchi|t,Yangirabod|t",
  "Qashqadaryo viloyati": "Qarshi|s,Shahrisabz|s,Chiroqchi|t,Dehqonobod|t,G'uzor|t,Kasbi|t,Kitob|t,Ko'kdala|t,Koson|t,Mirishkor|t,Muborak|t,Nishon|t,Qamashi|t,Qarshi|t,Shahrisabz|t,Yakkabog'|t",
  "Qoraqalpog'iston Respublikasi": "Nukus|s,Amudaryo|t,Beruniy|t,Bo'zatov|t,Chimboy|t,Ellikqal'a|t,Kegeyli|t,Mo'ynoq|t,Nukus|t,Qanliko'l|t,Qo'ng'irot|t,Qorao'zak|t,Shumanay|t,Taxiatosh|t,Taxtako'pir|t,To'rtko'l|t,Xo'jayli|t",
  "Samarqand viloyati": "Samarqand|s,Kattaqo'rg'on|s,Bulung'ur|t,Ishtixon|t,Jomboy|t,Kattaqo'rg'on|t,Narpay|t,Nurobod|t,Oqdaryo|t,Pastdarg'om|t,Paxtachi|t,Payariq|t,Qo'shrabot|t,Samarqand|t,Toyloq|t,Urgut|t",
  "Sirdaryo viloyati": "Guliston|s,Shirin|s,Yangiyer|s,Boyovut|t,Guliston|t,Mirzaobod|t,Oqoltin|t,Sardoba|t,Sayxunobod|t,Sirdaryo|t,Xovos|t",
  "Surxondaryo viloyati": "Termiz|s,Angor|t,Bandixon|t,Boysun|t,Denov|t,Jarqo'rg'on|t,Muzrabot|t,Oltinsoy|t,Qiziriq|t,Qumqo'rg'on|t,Sariosiyo|t,Sherobod|t,Sho'rchi|t,Termiz|t,Uzun|t",
};

const label = (e: string) => { const [n = "", k] = e.split("|"); return k === "s" ? `${n} shahri` : k === "t" ? `${n} tumani` : n; };

export const REGIONS: string[] = Object.keys(RAW);
export const districtsOf = (region: string): string[] => (RAW[region] ?? "").split(",").filter(Boolean).map(label);
