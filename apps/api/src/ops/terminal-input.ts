import { createInterface } from 'node:readline/promises';

// 접속 주소를 터미널에서 받는다. 파일·명령줄 인자·환경변수로 받으면 디스크나 셸 기록에 남는다.

export class InputCancelled extends Error {
  override readonly name = 'InputCancelled';
}

export function isInteractiveTerminal(input: NodeJS.ReadStream = process.stdin): boolean {
  return input.isTTY === true && typeof input.setRawMode === 'function';
}

export interface KeystrokeState {
  readonly value: string;
  readonly done: boolean;
  readonly cancelled: boolean;
}

const esc = '\u001b';

/**
 * raw 모드로 받은 입력 조각을 지금까지의 값에 반영한다.
 * Enter에서 끝나고, Ctrl+C·빈 값에서의 Ctrl+D는 취소, Backspace는 한 글자 삭제, Ctrl+U는 전체 삭제다.
 * 방향키 같은 escape 문자열과 붙여넣기 표시(ESC [200~ / ESC [201~)는 값에 넣지 않는다.
 */
export function applyKeystrokes(value: string, chunk: string): KeystrokeState {
  let current = value;
  const chars = [...chunk];
  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i]!;
    if (ch === esc) {
      // CSI 문자열(ESC [ ... 끝 글자)을 건너뛴다.
      if (chars[i + 1] === '[') {
        i += 2;
        while (i < chars.length && !/[A-Za-z~]/.test(chars[i]!)) i++;
      }
      continue;
    }
    if (ch === '\r' || ch === '\n') return { value: current, done: true, cancelled: false };
    if (ch === '\u0003') return { value: '', done: true, cancelled: true };
    if (ch === '\u0004') {
      if (current === '') return { value: '', done: true, cancelled: true };
      continue;
    }
    if (ch === '\u007f' || ch === '\b') {
      current = [...current].slice(0, -1).join('');
      continue;
    }
    if (ch === '\u0015') {
      current = '';
      continue;
    }
    if (ch < ' ') continue;
    current += ch;
  }
  return { value: current, done: false, cancelled: false };
}

/** 입력한 글자를 화면에 표시하지 않고 한 줄을 읽는다. Ctrl+C면 InputCancelled로 끝난다. */
export function readHiddenLine(
  prompt: string,
  input: NodeJS.ReadStream = process.stdin,
  output: NodeJS.WriteStream = process.stdout,
): Promise<string> {
  return new Promise((resolve, reject) => {
    let value = '';
    const finish = (cancelled: boolean) => {
      input.off('data', onData);
      input.setRawMode(false);
      input.pause();
      output.write('\n');
      if (cancelled) reject(new InputCancelled('입력을 취소했습니다.'));
      else resolve(value);
    };
    const onData = (chunk: Buffer | string) => {
      const state = applyKeystrokes(value, typeof chunk === 'string' ? chunk : chunk.toString('utf8'));
      value = state.value;
      if (state.done) finish(state.cancelled);
    };
    output.write(prompt);
    input.setRawMode(true);
    input.on('data', onData);
    input.resume();
  });
}

/** 입력한 글자를 표시하며 한 줄을 읽는다. 비밀값이 아닌 확인 입력에만 쓴다. */
export async function readVisibleLine(
  prompt: string,
  input: NodeJS.ReadStream = process.stdin,
  output: NodeJS.WriteStream = process.stdout,
): Promise<string> {
  const rl = createInterface({ input, output, terminal: true });
  const cancelled = new Promise<never>((_, reject) => rl.once('SIGINT', () => reject(new InputCancelled('입력을 취소했습니다.'))));
  try {
    return await Promise.race([rl.question(prompt), cancelled]);
  } finally {
    rl.close();
  }
}
