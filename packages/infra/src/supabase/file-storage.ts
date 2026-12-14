import type { FileStorage, SignedUpload } from '@gmep-hej/core';
import type { SupabaseClient } from '@supabase/supabase-js';
import { createServerClient, type SupabaseConnectionConfig } from './client';

export interface SupabaseFileStorageConfig extends SupabaseConnectionConfig {
  /** 비공개 버킷 이름. 생략하면 defaultStorageBucket */
  readonly bucket?: string;
  /** 조회 주소의 유효 시간(초). 생략하면 defaultViewUrlExpiresInSeconds */
  readonly viewUrlExpiresInSeconds?: number;
}

/** 프로필 사진(members/{회원 ID}/...)을 두는 비공개 버킷 */
export const defaultStorageBucket = 'member-photos';

/**
 * 조회 주소는 명부·프로필 응답마다 새로 발급한다. 한 화면을 보는 동안 이미지가 깨지지 않을 만큼 길고,
 * 주소가 밖으로 퍼져도 오래 쓰이지 않을 만큼 짧은 1시간으로 둔다.
 */
export const defaultViewUrlExpiresInSeconds = 60 * 60;

/**
 * Supabase Storage의 비공개 버킷으로 FileStorage를 구현한다. secret key로 호출하므로 서버에서만 쓴다.
 * 버킷은 비공개(public: false)로 만들고 RLS 정책을 두지 않는다. 업로드와 조회는 서명 주소로만 한다.
 */
export class SupabaseFileStorage implements FileStorage {
  private readonly client: SupabaseClient;
  readonly bucket: string;
  readonly viewUrlExpiresInSeconds: number;

  constructor(config: SupabaseFileStorageConfig) {
    // Storage 호출은 세션을 쓰지 않으므로 인스턴스 하나를 공유한다.
    this.client = createServerClient(config, config.secretKey);
    this.bucket = config.bucket ?? defaultStorageBucket;
    this.viewUrlExpiresInSeconds = config.viewUrlExpiresInSeconds ?? defaultViewUrlExpiresInSeconds;
  }

  /**
   * 서명 업로드 주소는 한 경로에 한 번 쓸 수 있고 Supabase 기본값으로 2시간 뒤 만료된다.
   * 서명 주소에는 파일 형식을 담을 수 없다. 브라우저가 업로드할 때 Content-Type을 보내고,
   * 허용 형식(image/jpeg, image/png, image/webp)과 크기 제한은 버킷 설정으로 막는다.
   */
  async createUploadUrl(path: string, _options?: { contentType?: string }): Promise<SignedUpload> {
    const { data, error } = await this.files().createSignedUploadUrl(path);
    if (error) throw error;
    return { path: data.path, url: data.signedUrl };
  }

  /** 파일이 없는 경로는 결과에서 뺀다. */
  async createViewUrls(paths: readonly string[]): Promise<ReadonlyMap<string, string>> {
    if (paths.length === 0) return new Map();
    const { data, error } = await this.files().createSignedUrls([...paths], this.viewUrlExpiresInSeconds);
    if (error) throw error;
    const urls = new Map<string, string>();
    for (const item of data) {
      if (item.error === null && item.path !== null && item.signedUrl) urls.set(item.path, item.signedUrl);
    }
    return urls;
  }

  /** 없는 경로는 Storage가 건너뛴다. */
  async delete(paths: readonly string[]): Promise<void> {
    if (paths.length === 0) return;
    const { error } = await this.files().remove([...paths]);
    if (error) throw error;
  }

  private files() {
    return this.client.storage.from(this.bucket);
  }
}

export function createSupabaseFileStorage(config: SupabaseFileStorageConfig): SupabaseFileStorage {
  return new SupabaseFileStorage(config);
}
