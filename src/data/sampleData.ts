export interface SampleFileItem {
  path: string;
  size: number; // in bytes
}

export const SAMPLE_DIRECTORY_LIST: SampleFileItem[] = [
  // === PS5 - Testados (.pkg já com versão + pasta DLC com DLC em pasta e .pkg) ===
  { path: 'D:/Jogos/PS5/Testados/God of War Ragnarok/God of War Ragnarok [PPSA08329] [v5.01].pkg', size: 84000000000 },
  { path: 'D:/Jogos/PS5/Testados/God of War Ragnarok/DLC/Valhalla/sce_sys/param.json', size: 8192 },
  { path: 'D:/Jogos/PS5/Testados/God of War Ragnarok/DLC/Valhalla/data/chunk0.pak', size: 7600000000 },
  { path: 'D:/Jogos/PS5/Testados/God of War Ragnarok/DLC/Risen_Snow_Armor.pkg', size: 45000000 },

  // === PS5 - Testados (Formato Pasta com versão na pasta + DLC em pasta) ===
  { path: "D:/Jogos/PS5/Testados/Demon's Souls [v1.004]/eboot.bin", size: 85000000 },
  { path: "D:/Jogos/PS5/Testados/Demon's Souls [v1.004]/sce_sys/param.json", size: 16384 },
  { path: "D:/Jogos/PS5/Testados/Demon's Souls [v1.004]/data/chunks/chunk0.bin", size: 32000000000 },

  // === PS5 - Testados (.exfat com versão) ===
  { path: "D:/Jogos/PS5/Testados/Marvel's Spider-Man 2 [PPSA03016] [v1.002.000].exfat", size: 89000000000 },

  // === PS5 - Nao Testados (Compactado .rar multi-part com versão) ===
  { path: 'D:/Jogos/PS5/Nao Testados/Gran Turismo 7 [PPSA01317] [v1.42].part1.rar', size: 52000000000 },
  { path: 'D:/Jogos/PS5/Nao Testados/Gran Turismo 7 [PPSA01317] [v1.42].part2.rar', size: 51000000000 },

  // === PS4 - Testados (.pkg com versão + pasta DLC com vários .pkg) ===
  { path: 'D:/Jogos/PS4/Testados/Bloodborne/Bloodborne [CUSA00900] [v1.09] [Fix 5.05].pkg', size: 36000000000 },
  { path: 'D:/Jogos/PS4/Testados/Bloodborne/DLC/The_Old_Hunters.pkg', size: 120000000 },

  { path: 'D:/Jogos/PS4/Testados/Ghost of Tsushima/UP9000-CUSA11456_00-GHOSTSHIP0000001-A0218-V0100.pkg', size: 58000000000 },
  { path: 'D:/Jogos/PS4/Testados/Ghost of Tsushima/DLC/Iki_Island/data0.bin', size: 14000000000 },
  { path: 'D:/Jogos/PS4/Testados/Ghost of Tsushima/DLC/Iki_Island/data1.bin', size: 8000000000 },
  { path: 'D:/Jogos/PS4/Testados/Ghost of Tsushima/DLC/Legends_Mode.pkg', size: 3200000000 },

  // === PS4 - Nao Testados (Compactado .rar com versão) ===
  { path: 'D:/Jogos/PS4/Nao Testados/The Last of Us Part II [CUSA07820] [v1.08].rar', size: 76000000000 },

  // === PS3 - Testados (.pkg com versão + pasta DLC) ===
  { path: 'D:/Jogos/PS3/Testados/The Last of Us/The Last of Us [BCUS98174] [v1.11].pkg', size: 26000000000 },
  { path: 'D:/Jogos/PS3/Testados/The Last of Us/DLC/Left_Behind.pkg', size: 5200000000 },
  { path: 'D:/Jogos/PS3/Testados/The Last of Us/DLC/Grounded_Mode/USRDIR/data.psarc', size: 420000000 },
  { path: 'D:/Jogos/PS3/Testados/The Last of Us/DLC/Grounded_Mode/PARAM.SFO', size: 4096 },

  // === Switch (exemplos mantidos com update e DLCs) ===
  { path: 'D:/Jogos/Switch/Mario/mario.nsp', size: 14300000000 },
  { path: 'D:/Jogos/Switch/Mario/mario_update_1.2.nsp', size: 1200000000 },
  { path: 'D:/Jogos/Switch/Mario/mario_dlc.nsp', size: 450000000 },
  { path: 'D:/Jogos/Switch/Zelda Tears of the Kingdom/zelda_totk.nsp', size: 18200000000 },
  { path: 'D:/Jogos/Switch/Zelda Tears of the Kingdom/zelda_totk_update_v1.2.1.nsp', size: 3400000000 },
  { path: 'D:/Jogos/Switch/Zelda Tears of the Kingdom/zelda_dlc_master_mode.nsp', size: 180000000 },
  { path: 'D:/Jogos/Switch/Zelda Tears of the Kingdom/zelda_dlc_expansion2.nsp', size: 520000000 },
  { path: 'D:/Jogos/Switch/Outer Wilds/Outer Wilds [01003DC0144B6000][BASE].nsp', size: 3200000000 },
  { path: 'D:/Jogos/Switch/Outer Wilds/Outer Wilds [01003DC0144B6800][v327680][1.1.15.1027][UPD].rar', size: 1400000000 },
  { path: 'D:/Jogos/Switch/Super Smash Bros Ultimate/smash_bros.nsp', size: 16000000000 },
  { path: 'D:/Jogos/Switch/Super Smash Bros Ultimate/Update/smash_update_v13.0.1.nsp', size: 3200000000 },
  { path: 'D:/Jogos/Switch/Super Smash Bros Ultimate/DLC/fighter_pass_1.nsp', size: 450000000 },
  { path: 'D:/Jogos/Switch/Super Smash Bros Ultimate/DLC/fighter_pass_2.nsp', size: 680000000 },
  { path: 'D:/Jogos/Switch/Super Smash Bros Ultimate/DLC/piranha_plant.nsp', size: 120000000 },
  { path: 'D:/Jogos/Switch/Kirby and the Forgotten Land/Kirby [01004D300C5AE000][BASE].nsp', size: 5800000000 },
  { path: 'D:/Jogos/Switch/Kirby and the Forgotten Land/Kirby [01004D300C5AE800][327680][1.3.0].nsp', size: 1100000000 },
];

export const RAW_TEXT_SAMPLE = SAMPLE_DIRECTORY_LIST.map(item => item.path.replace(/\//g, '\\')).join('\n');
