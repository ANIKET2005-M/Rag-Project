
export interface DocumentChunk {
  id: string;
  documentId: string;
  documentName: string;
  text: string;
  metadata: {
    pageNumber?: number;
    section?: string;
  };
}

export type DocumentStatus = 'processing' | 'indexed' | 'failed';

export interface RegulatoryDocument {
  id: string;
  name: string;
  content: string;
  uploadDate: Date;
  chunks: DocumentChunk[];
  status: DocumentStatus;
}

export interface Citation {
  sourceId: string;
  documentName: string;
  pageNumber?: number;
  textSnippet: string;
}

export type GroundednessLevel = 'high' | 'medium' | 'low';
export type AnswerType = 'exact' | 'summary' | 'clauses';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  citations?: Citation[];
  groundednessScore?: GroundednessLevel;
  timestamp: Date;
  mode?: AnswerType;
}

export enum ProcessingStatus {
  IDLE = 'IDLE',
  UPLOADING = 'UPLOADING',
  CHUNKING = 'CHUNKING',
  INDEXING = 'INDEXING',
  COMPLETED = 'COMPLETED',
  ERROR = 'ERROR'
}
