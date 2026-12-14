const tokens = ['bg', 'panel', 'ink', 'mute', 'line', 'brick', 'brick-ink', 'soft'] as const;

const swatchClass: Record<(typeof tokens)[number], string> = {
  bg: 'bg-bg',
  panel: 'bg-panel',
  ink: 'bg-ink',
  mute: 'bg-mute',
  line: 'bg-line',
  brick: 'bg-brick',
  'brick-ink': 'bg-brick-ink',
  soft: 'bg-soft',
};

export function App() {
  return (
    <main className="mx-auto max-w-[1240px] px-[clamp(16px,4vw,40px)] py-10">
      <h1 className="text-4xl font-extrabold">
        GMEP <b className="text-brick">Hej</b> 동문회
      </h1>
      <p className="mt-2 text-mute">테마 토큰 확인용 화면</p>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {tokens.map((token) => (
          <li key={token} className="rounded-lg border border-line bg-panel p-3">
            <span className={`block h-10 rounded-md border border-line ${swatchClass[token]}`} />
            <code className="mt-2 block text-sm">--{token}</code>
          </li>
        ))}
      </ul>
      <button
        type="button"
        className="mt-6 min-h-11 rounded-lg border-[1.5px] border-brick bg-brick px-[18px] font-semibold text-brick-ink"
      >
        가입 신청
      </button>
    </main>
  );
}
