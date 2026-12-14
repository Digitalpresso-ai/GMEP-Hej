import type { UseCaseDependencies } from '../../src/application/usecases/types';

export interface RecordedDependencies<T extends UseCaseDependencies> {
  /** 저장소·포트 메서드 호출을 기록하는 객체. 유스케이스에 이 값을 넘긴다. */
  readonly deps: T;
  /** 'members.findById'처럼 '필드.메서드' 형태로 호출 순서대로 기록한다. */
  readonly calls: string[];
}

/**
 * 저장소·포트의 모든 메서드 호출을 기록한다. config는 포트가 아니므로 감싸지 않는다.
 * unitOfWork.run 안에서 받는 저장소도 감싸서 트랜잭션 안의 호출까지 기록한다.
 */
export function recordCalls<T extends UseCaseDependencies>(source: T): RecordedDependencies<T> {
  const calls: string[] = [];
  const wrapped: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    wrapped[key] = key === 'config' ? value : wrap(key, value as object, calls);
  }
  return { deps: wrapped as T, calls };
}

function wrap<O extends object>(name: string, target: O, calls: string[]): O {
  return new Proxy(target, {
    get(object, property, receiver) {
      const value: unknown = Reflect.get(object, property, receiver);
      if (typeof value !== 'function' || typeof property !== 'string') return value;
      return (...args: unknown[]) => {
        calls.push(`${name}.${property}`);
        if (name === 'unitOfWork' && property === 'run') {
          const work = args[0] as (repositories: Record<string, object>) => Promise<unknown>;
          return (value as (w: typeof work) => Promise<unknown>).call(object, (repositories) =>
            work(
              Object.fromEntries(
                Object.entries(repositories).map(([repo, impl]) => [repo, wrap(`${name}.${repo}`, impl, calls)]),
              ),
            ),
          );
        }
        return (value as (...a: unknown[]) => unknown).apply(object, args);
      };
    },
  });
}
