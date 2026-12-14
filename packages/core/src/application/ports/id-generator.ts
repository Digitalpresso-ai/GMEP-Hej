export interface IdGenerator {
  /** 호출할 때마다 겹치지 않는 ID */
  next(): string;
}
