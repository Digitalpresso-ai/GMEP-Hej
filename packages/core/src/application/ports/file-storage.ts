export interface SignedUpload {
  readonly path: string;
  /** 만료 시간이 있는 업로드 주소. 브라우저가 이 주소로 파일을 보낸다. */
  readonly url: string;
}

/** 버킷은 비공개다. 업로드와 조회는 만료 시간이 있는 서명 주소로만 한다. */
export interface FileStorage {
  createUploadUrl(path: string, options?: { contentType?: string }): Promise<SignedUpload>;
  /** 경로 → 조회 주소. 파일이 없는 경로는 결과에서 빠질 수 있다. */
  createViewUrls(paths: readonly string[]): Promise<ReadonlyMap<string, string>>;
  /** 없는 경로가 섞여 있어도 성공한다. */
  delete(paths: readonly string[]): Promise<void>;
}
