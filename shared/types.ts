export interface Chunk {
  id: string;
  source: string;
  heading: string;
  startLine: number;
  endLine: number;
  content: string;
}
export interface Evidence extends Chunk {
  score: number;
  citation: number;
}
export interface DocumentInfo {
  source: string;
  chunks: number;
}
export interface LibraryInfo {
  id: string;
  documents: DocumentInfo[];
  chunkCount: number;
}
export interface HistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}
export interface ChatSources {
  evidence: Evidence[];
  trace: ChatResult['trace'];
}
export interface ChatResult {
  answer: string;
  evidence: Evidence[];
  trace: {
    retrievalMs: number;
    totalMs: number;
    candidates: number;
    embeddingModel: string;
    chatModel: string;
  };
}
export interface LibraryStatus {
  documents: DocumentInfo[];
  libraries: LibraryInfo[];
  indexedAt: string | null;
  chunkCount: number;
  chatConfigured: boolean;
  embeddingConfigured: boolean;
  indexCompatible: boolean;
}
