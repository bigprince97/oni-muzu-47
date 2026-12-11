import type { LegalRoute } from '../game/legal.ts';

const CONTACT_EMAIL = import.meta.env?.VITE_CONTACT_EMAIL?.trim() ?? '';

export function LegalFooter({ onNavigate }: { onNavigate: (path: string) => void }) {
  const links = [
    { href: '/privacy', label: 'プライバシーポリシー' },
    { href: '/terms', label: '利用規約' },
    { href: '/contact', label: 'お問い合わせ' },
  ];
  return (
    <footer className="legal-footer">
      {links.map((link, index) => (
        <span key={link.href}>
          {index > 0 ? <span aria-hidden="true"> · </span> : null}
          <a
            href={link.href}
            onClick={(event) => {
              event.preventDefault();
              onNavigate(link.href);
            }}
          >
            {link.label}
          </a>
        </span>
      ))}
    </footer>
  );
}

export function LegalPage({ route, onHome }: { route: LegalRoute; onHome: () => void }) {
  return (
    <article className="screen legal-page" data-testid={`legal-${route}`}>
      <button type="button" className="text-btn" onClick={onHome}>
        ホームへ戻る
      </button>
      {route === 'privacy' ? <PrivacyBody /> : null}
      {route === 'terms' ? <TermsBody /> : null}
      {route === 'contact' ? <ContactBody /> : null}
    </article>
  );
}

function PrivacyBody() {
  return (
    <>
      <h1>プライバシーポリシー</h1>
      <p>
        「鬼ムズ！47都道府県 3マッチ」（以下「本ゲーム」）は、プレイに必要な範囲で端末内の情報と匿名の成績だけを扱います。氏名、電話番号、住所、正確な位置情報は収集しません。
      </p>
      <h2>広告（Google AdSense / H5 Games Ads）</h2>
      <p>
        本ゲームは Google AdSense および H5 Games Ads などの第三者配信広告を表示することがあります。広告配信のために Google を含む第三者が Cookie やそれに類する識別子を使い、あなたのブラウザに広告を配信・測定する場合があります。
      </p>
      <p>
        パーソナライズド広告は、Google の広告設定ページ（
        <a href="https://adssettings.google.com/" target="_blank" rel="noopener noreferrer">
          https://adssettings.google.com/
        </a>
        ）から無効にできます。Google による広告向け技術の説明は
        <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener noreferrer">
          https://policies.google.com/technologies/ads
        </a>
        をご覧ください。
      </p>
      <h2>端末内の保存（localStorage）</h2>
      <p>次の情報は、このブラウザの localStorage にだけ保存します。サーバーへ自動で送る個人プロフィールではありません。</p>
      <ul>
        <li>選んだ都道府県</li>
        <li>音のミュート設定</li>
        <li>成績の重複を避けるための匿名プレイヤー ID（ランダムな UUID）</li>
      </ul>
      <h2>ランキングに保存する情報</h2>
      <p>
        ランキング用のサーバーには、選んだ都道府県と、匿名の挑戦回数・クリア回数を保存します。あわせて上の匿名 ID を、同じプレイの二重計上を防ぐためだけに使います。氏名やメールアドレスとは結び付けません。個人を特定できる情報は収集しません。
      </p>
      <h2>改定</h2>
      <p>本ポリシーは内容を見直すことがあります。改定後の文章は、このページに掲載した時点から適用されます。</p>
    </>
  );
}

function TermsBody() {
  return (
    <>
      <h1>利用規約・免責事項</h1>
      <p>本ゲームはブラウザで無料で遊べます。プレイをもって、このページの内容に同意したものとみなします。</p>
      <h2>禁止事項</h2>
      <p>
        ランキングへの不正な書き込み、自動ツールによる大量の挑戦、他のプレイヤーへのなりすまし、本ゲームの運営を妨げる行為は禁止です。運営は不正な成績を削除したり、記録の受け付けを止めたりできます。
      </p>
      <h2>配信・動画投稿・収益化</h2>
      <p>
        YouTube、Twitch、TikTok、ニコニコ、VTuber 配信などでのプレイ・実況・切り抜き、およびスーパーチャットやメンバーシップなどの収益化は OK です。ゲーム本体を有料アプリや広告サイトとして再配布することはご遠慮ください。
      </p>
      <h2>免責</h2>
      <p>
        本ゲームは現状のまま提供します。通信状況、端末、広告の表示、成績の反映について、特定の結果を保証しません。本ゲームの利用によって生じた損害について、運営は法令で認められる範囲を超えて責任を負いません。
      </p>
    </>
  );
}

function ContactBody() {
  return (
    <>
      <h1>運営者情報・お問い合わせ</h1>
      <p>運営者：鬼ムズ！47都道府県 3マッチ 運営チーム</p>
      <h2>連絡先</h2>
      {CONTACT_EMAIL ? (
        <p>
          メール：
          <a href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a>
        </p>
      ) : (
        <p>
          メール：未設定です。公開用ドメインが決まり、環境変数 <code>VITE_CONTACT_EMAIL</code> を入れると、この欄に送信先が表示されます。
        </p>
      )}
      <p>
        X（Twitter）でのご連絡：公式アカウントを掲載するまでは、ゲーム名「鬼ムズ！47都道府県 3マッチ」で探し、運営チーム宛ての案内に従ってください。不具合の報告は、起きた画面（第1ステージ / 第2ステージ / ランキング）と、お使いのブラウザが分かると助かります。
      </p>
    </>
  );
}
