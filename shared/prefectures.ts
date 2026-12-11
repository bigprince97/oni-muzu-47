export type RegionId =
  | 'hokkaido-tohoku'
  | 'kanto'
  | 'chubu'
  | 'kansai'
  | 'chugoku-shikoku'
  | 'kyushu-okinawa';

export type Prefecture = {
  id: string;
  name: string;
  short: string;
  region: RegionId;
};

export const REGIONS: { id: RegionId; name: string }[] = [
  { id: 'hokkaido-tohoku', name: '北海道・東北' },
  { id: 'kanto', name: '関東' },
  { id: 'chubu', name: '中部' },
  { id: 'kansai', name: '関西' },
  { id: 'chugoku-shikoku', name: '中国・四国' },
  { id: 'kyushu-okinawa', name: '九州・沖縄' },
];

export const PREFECTURES: Prefecture[] = [
  { id: 'hokkaido', name: '北海道', short: '北海道', region: 'hokkaido-tohoku' },
  { id: 'aomori', name: '青森県', short: '青森', region: 'hokkaido-tohoku' },
  { id: 'iwate', name: '岩手県', short: '岩手', region: 'hokkaido-tohoku' },
  { id: 'miyagi', name: '宮城県', short: '宮城', region: 'hokkaido-tohoku' },
  { id: 'akita', name: '秋田県', short: '秋田', region: 'hokkaido-tohoku' },
  { id: 'yamagata', name: '山形県', short: '山形', region: 'hokkaido-tohoku' },
  { id: 'fukushima', name: '福島県', short: '福島', region: 'hokkaido-tohoku' },

  { id: 'ibaraki', name: '茨城県', short: '茨城', region: 'kanto' },
  { id: 'tochigi', name: '栃木県', short: '栃木', region: 'kanto' },
  { id: 'gunma', name: '群馬県', short: '群馬', region: 'kanto' },
  { id: 'saitama', name: '埼玉県', short: '埼玉', region: 'kanto' },
  { id: 'chiba', name: '千葉県', short: '千葉', region: 'kanto' },
  { id: 'tokyo', name: '東京都', short: '東京', region: 'kanto' },
  { id: 'kanagawa', name: '神奈川県', short: '神奈川', region: 'kanto' },

  { id: 'niigata', name: '新潟県', short: '新潟', region: 'chubu' },
  { id: 'toyama', name: '富山県', short: '富山', region: 'chubu' },
  { id: 'ishikawa', name: '石川県', short: '石川', region: 'chubu' },
  { id: 'fukui', name: '福井県', short: '福井', region: 'chubu' },
  { id: 'yamanashi', name: '山梨県', short: '山梨', region: 'chubu' },
  { id: 'nagano', name: '長野県', short: '長野', region: 'chubu' },
  { id: 'gifu', name: '岐阜県', short: '岐阜', region: 'chubu' },
  { id: 'shizuoka', name: '静岡県', short: '静岡', region: 'chubu' },
  { id: 'aichi', name: '愛知県', short: '愛知', region: 'chubu' },

  { id: 'mie', name: '三重県', short: '三重', region: 'kansai' },
  { id: 'shiga', name: '滋賀県', short: '滋賀', region: 'kansai' },
  { id: 'kyoto', name: '京都府', short: '京都', region: 'kansai' },
  { id: 'osaka', name: '大阪府', short: '大阪', region: 'kansai' },
  { id: 'hyogo', name: '兵庫県', short: '兵庫', region: 'kansai' },
  { id: 'nara', name: '奈良県', short: '奈良', region: 'kansai' },
  { id: 'wakayama', name: '和歌山県', short: '和歌山', region: 'kansai' },

  { id: 'tottori', name: '鳥取県', short: '鳥取', region: 'chugoku-shikoku' },
  { id: 'shimane', name: '島根県', short: '島根', region: 'chugoku-shikoku' },
  { id: 'okayama', name: '岡山県', short: '岡山', region: 'chugoku-shikoku' },
  { id: 'hiroshima', name: '広島県', short: '広島', region: 'chugoku-shikoku' },
  { id: 'yamaguchi', name: '山口県', short: '山口', region: 'chugoku-shikoku' },
  { id: 'tokushima', name: '徳島県', short: '徳島', region: 'chugoku-shikoku' },
  { id: 'kagawa', name: '香川県', short: '香川', region: 'chugoku-shikoku' },
  { id: 'ehime', name: '愛媛県', short: '愛媛', region: 'chugoku-shikoku' },
  { id: 'kochi', name: '高知県', short: '高知', region: 'chugoku-shikoku' },

  { id: 'fukuoka', name: '福岡県', short: '福岡', region: 'kyushu-okinawa' },
  { id: 'saga', name: '佐賀県', short: '佐賀', region: 'kyushu-okinawa' },
  { id: 'nagasaki', name: '長崎県', short: '長崎', region: 'kyushu-okinawa' },
  { id: 'kumamoto', name: '熊本県', short: '熊本', region: 'kyushu-okinawa' },
  { id: 'oita', name: '大分県', short: '大分', region: 'kyushu-okinawa' },
  { id: 'miyazaki', name: '宮崎県', short: '宮崎', region: 'kyushu-okinawa' },
  { id: 'kagoshima', name: '鹿児島県', short: '鹿児島', region: 'kyushu-okinawa' },
  { id: 'okinawa', name: '沖縄県', short: '沖縄', region: 'kyushu-okinawa' },
];

const BY_ID = new Map(PREFECTURES.map((prefecture) => [prefecture.id, prefecture]));

export function prefectureById(id: string): Prefecture | undefined {
  return BY_ID.get(id);
}

export function isPrefectureId(id: string): boolean {
  return BY_ID.has(id);
}
