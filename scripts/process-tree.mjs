// 자식 명령을 프로세스 그룹으로 실행하고, 종료할 때 그룹 전체(손자 프로세스 포함)에 신호를 보낸다.
// pnpm·tsx·vite는 자식 프로세스를 다시 만들기 때문에 직계 자식만 종료하면 포트를 잡은 프로세스가 남는다.
import { spawn } from 'node:child_process';

const graceMs = 5_000;

export function spawnCommand(command, args, { cwd, env, name } = {}) {
  const child = spawn(command, args, { cwd, env, stdio: 'inherit', detached: true });
  child.label = name ?? command;
  child.on('error', (error) => {
    console.error(`${child.label} 실행 실패: ${error.message}`);
  });
  return child;
}

export function isRunning(child) {
  return child.exitCode === null && child.signalCode === null && child.pid !== undefined;
}

/** 그룹 전체에 신호를 보낸다. 이미 끝난 그룹이면 아무것도 하지 않는다. */
export function signalTree(child, signal) {
  if (child.pid === undefined) return;
  try {
    process.kill(-child.pid, signal);
  } catch {
    // 그룹이 이미 없다.
  }
}

/** SIGTERM을 보내고, 정해진 시간 안에 끝나지 않으면 SIGKILL을 보낸다. 모두 끝나면 resolve. */
export function stopAll(children, signal = 'SIGTERM') {
  const waits = children.map(
    (child) =>
      new Promise((resolve) => {
        if (!isRunning(child)) {
          // 직계 자식은 끝났어도 그룹의 다른 프로세스가 남아 있을 수 있다.
          signalTree(child, 'SIGKILL');
          resolve();
          return;
        }
        const timer = setTimeout(() => signalTree(child, 'SIGKILL'), graceMs);
        child.once('exit', () => {
          clearTimeout(timer);
          signalTree(child, 'SIGKILL');
          resolve();
        });
        signalTree(child, signal);
      }),
  );
  return Promise.all(waits);
}

/** 이 프로세스가 받은 종료 신호를 자식 그룹에 전달하고, 자식이 모두 끝나면 종료한다. */
export function forwardSignals(children) {
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.on(signal, () => {
      if (stopping) return;
      stopping = true;
      void stopAll(children, signal).then(() => process.exit(signal === 'SIGINT' ? 130 : 143));
    });
  }
  return () => stopping;
}
