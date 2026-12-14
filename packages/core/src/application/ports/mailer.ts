export interface Mail {
  readonly to: string;
  readonly subject: string;
  /** 일반 텍스트 본문 */
  readonly text: string;
}

export interface Mailer {
  /** 발송에 실패하면 오류를 발생시킨다. 승인 메일처럼 실패해도 저장을 유지할지는 유스케이스가 정한다. */
  send(mail: Mail): Promise<void>;
}
