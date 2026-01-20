
import { DocumentChunk, RegulatoryDocument, GroundednessLevel } from '../types';

export interface RetrievalResult {
  chunks: DocumentChunk[];
  confidence: GroundednessLevel;
}

export class RAGEngine {
  private static CHUNK_SIZE = 800;
  private static CHUNK_OVERLAP = 150;

  /**
   * Processes raw text into overlapping chunks for better context preservation.
   */
  static processDocument(id: string, name: string, content: string): RegulatoryDocument {
    const chunks: DocumentChunk[] = [];
    const words = content.split(/\s+/);
    
    let currentPos = 0;
    let chunkCount = 0;

    while (currentPos < words.length) {
      const chunkWords = words.slice(currentPos, currentPos + Math.floor(this.CHUNK_SIZE / 5)); // Approx word count
      const text = chunkWords.join(' ');
      
      chunks.push({
        id: `${id}-chunk-${chunkCount}`,
        documentId: id,
        documentName: name,
        text,
        metadata: {
          pageNumber: Math.floor(chunkCount / 3) + 1, // Simulated page number
          section: `Section ${Math.floor(chunkCount / 5) + 1}`
        }
      });

      currentPos += Math.floor((this.CHUNK_SIZE - this.CHUNK_OVERLAP) / 5);
      chunkCount++;
    }

    return {
      id,
      name,
      content,
      uploadDate: new Date(),
      chunks,
      status: 'indexed'
    };
  }

  /**
   * Simple keyword-based retrieval for demonstration.
   */
  static retrieveRelevantChunks(query: string, documents: RegulatoryDocument[], limit: number = 5): RetrievalResult {
    // Only retrieve from fully indexed documents
    const indexedDocs = documents.filter(doc => doc.status === 'indexed');
    const allChunks = indexedDocs.flatMap(doc => doc.chunks);
    const queryTerms = query.toLowerCase().split(/\s+/).filter(t => t.length > 3);

    const scoredChunks = allChunks.map(chunk => {
      let score = 0;
      const text = chunk.text.toLowerCase();
      queryTerms.forEach(term => {
        if (text.includes(term)) score += 1;
      });
      return { chunk, score };
    });

    const relevant = scoredChunks
      .sort((a, b) => b.score - a.score)
      .slice(0, limit)
      .filter(item => item.score > 0);

    const chunks = relevant.map(item => item.chunk);
    
    // Calculate confidence based on top scores and coverage
    const maxScore = relevant.length > 0 ? relevant[0].score : 0;
    const avgScore = relevant.length > 0 ? relevant.reduce((acc, curr) => acc + curr.score, 0) / relevant.length : 0;
    
    let confidence: GroundednessLevel = 'low';
    if (maxScore >= 3 && avgScore >= 1.5) {
      confidence = 'high';
    } else if (maxScore >= 1) {
      confidence = 'medium';
    }

    return {
      chunks,
      confidence
    };
  }
}
