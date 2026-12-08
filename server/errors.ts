export class HttpError extends Error {
  constructor(
    public readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

// Never expose upstream SDK errors: providers may echo credentials or document content.
export function publicError(error: unknown): string {
  return error instanceof HttpError
    ? error.message
    : '模型服务请求失败，请检查接口配置、额度及网络连接';
}
