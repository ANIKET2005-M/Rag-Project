
import React, { useState, useCallback, useRef, useEffect } from 'react';
import { 
  FileText, 
  Upload, 
  Send, 
  BookOpen, 
  CheckCircle, 
  AlertCircle, 
  ChevronRight,
  Database,
  Trash2,
  HelpCircle,
  ExternalLink,
  Info,
  ShieldCheck,
  ShieldAlert,
  ShieldEllipsis,
  Search,
  Scale,
  History,
  Clock,
  Loader2,
  XCircle,
  Zap,
  LayoutList,
  AlignLeft,
  FileSearch
} from 'lucide-react';
import { RegulatoryDocument, ChatMessage, ProcessingStatus, DocumentChunk, Citation, GroundednessLevel, AnswerType } from './types';
import { RAGEngine } from './services/ragEngine';
import { generateGroundedAnswer } from './services/geminiService';

/**
 * Enhanced Tooltip component for citation previews with better styling
 */
const CitationTooltip: React.FC<{ citation: Citation; visible: boolean }> = ({ citation, visible }) => {
  if (!visible) return null;
  return (
    <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-3 w-72 p-4 bg-white border border-slate-200 rounded-2xl shadow-2xl z-[60] animate-in fade-in zoom-in-95 slide-in-from-bottom-2 duration-200 pointer-events-none overflow-hidden">
      <div className="absolute top-0 left-0 w-full h-1 bg-blue-500"></div>
      <div className="flex items-center gap-2 mb-3 pb-2 border-b border-slate-100">
        <div className="p-1.5 bg-blue-50 rounded-lg">
          <FileText className="w-3.5 h-3.5 text-blue-600" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[10px] font-black text-slate-900 truncate uppercase tracking-tight leading-none">
            {citation.documentName}
          </p>
          {citation.pageNumber && (
            <p className="text-[9px] text-slate-400 font-bold uppercase mt-1">Reference: Page {citation.pageNumber}</p>
          )}
        </div>
      </div>
      <div className="relative">
        <span className="absolute -left-1 top-0 text-blue-200 text-3xl font-serif italic opacity-50 select-none">“</span>
        <p className="text-[11px] text-slate-600 leading-relaxed italic relative z-10 pl-3 pr-2">
          {citation.textSnippet}
        </p>
      </div>
      <div className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 w-3 h-3 bg-white border-r border-b border-slate-200 rotate-45"></div>
    </div>
  );
};

/**
 * Renders text with clickable and hoverable [n] citation markers.
 */
const GroundedResponse: React.FC<{ 
  content: string; 
  citations?: Citation[]; 
  onCitationClick: (citation: Citation, index: number) => void;
  highlightedIndex: number | null;
}> = ({ content, citations, onCitationClick, highlightedIndex }) => {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  if (!citations || citations.length === 0) return <div className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700">{content}</div>;

  const parts = content.split(/(\[\d+\])/g);

  return (
    <div className="text-sm leading-relaxed whitespace-pre-wrap text-slate-700">
      {parts.map((part, i) => {
        const match = part.match(/\[(\d+)\]/);
        if (match) {
          const index = parseInt(match[1]) - 1;
          const citation = citations[index];
          if (citation) {
            const isHighlighted = highlightedIndex === index;
            return (
              <span key={i} className="relative inline-block align-baseline">
                <button
                  onClick={() => onCitationClick(citation, index)}
                  onMouseEnter={() => setHoveredIndex(index)}
                  onMouseLeave={() => setHoveredIndex(null)}
                  className={`mx-1 inline-flex items-center justify-center min-w-[1.4rem] h-5.5 px-1.5 rounded-md text-[10px] font-black transition-all transform active:scale-90 ${
                    isHighlighted 
                    ? 'bg-blue-600 text-white shadow-lg ring-2 ring-blue-100 scale-110' 
                    : 'bg-blue-100 text-blue-700 hover:bg-blue-200 hover:shadow-sm'
                  }`}
                >
                  {match[1]}
                </button>
                <CitationTooltip citation={citation} visible={hoveredIndex === index} />
              </span>
            );
          }
        }
        return <span key={i}>{part}</span>;
      })}
    </div>
  );
};

const GroundednessBadge: React.FC<{ level: GroundednessLevel }> = ({ level }) => {
  const styles = {
    high: {
      bg: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      icon: <ShieldCheck className="w-3.5 h-3.5" />,
      text: 'Verified Analysis'
    },
    medium: {
      bg: 'bg-amber-50 text-amber-700 border-amber-200',
      icon: <ShieldEllipsis className="w-3.5 h-3.5" />,
      text: 'Partial Verification'
    },
    low: {
      bg: 'bg-rose-50 text-rose-700 border-rose-200',
      icon: <ShieldAlert className="w-3.5 h-3.5" />,
      text: 'No Matching Context'
    }
  }[level];

  return (
    <div className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[10px] font-black uppercase tracking-wider shadow-sm transition-all hover:shadow-md ${styles.bg}`}>
      {styles.icon}
      {styles.text}
    </div>
  );
};

const App: React.FC = () => {
  const [documents, setDocuments] = useState<RegulatoryDocument[]>([]);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<ProcessingStatus>(ProcessingStatus.IDLE);
  const [activeDoc, setActiveDoc] = useState<RegulatoryDocument | null>(null);
  const [isProcessingAI, setIsProcessingAI] = useState(false);
  const [highlightedCitation, setHighlightedCitation] = useState<{ msgId: string, index: number } | null>(null);
  const [sidebarTab, setSidebarTab] = useState<'vault' | 'history'>('vault');
  const [answerMode, setAnswerMode] = useState<AnswerType>('exact');
  
  const scrollRef = useRef<HTMLDivElement>(null);
  const messageRefs = useRef<{ [key: string]: HTMLDivElement | null }>({});

  useEffect(() => {
    if (scrollRef.current && !isProcessingAI) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isProcessingAI]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const docId = crypto.randomUUID();
    
    const processingDoc: RegulatoryDocument = {
      id: docId,
      name: file.name,
      content: '',
      uploadDate: new Date(),
      chunks: [],
      status: 'processing'
    };

    setDocuments(prev => [...prev, processingDoc]);
    setStatus(ProcessingStatus.UPLOADING);
    
    const reader = new FileReader();
    reader.onload = async (event) => {
      try {
        const content = event.target?.result as string;
        setStatus(ProcessingStatus.CHUNKING);
        
        await new Promise(r => setTimeout(r, 800));

        const finalDoc = RAGEngine.processDocument(docId, file.name, content);
        
        setDocuments(prev => prev.map(d => d.id === docId ? finalDoc : d));
        setStatus(ProcessingStatus.COMPLETED);
        setTimeout(() => setStatus(ProcessingStatus.IDLE), 2000);
      } catch (error) {
        setDocuments(prev => prev.map(d => d.id === docId ? { ...d, status: 'failed' } : d));
        setStatus(ProcessingStatus.ERROR);
        setTimeout(() => setStatus(ProcessingStatus.IDLE), 3000);
      }
    };

    reader.onerror = () => {
      setDocuments(prev => prev.map(d => d.id === docId ? { ...d, status: 'failed' } : d));
      setStatus(ProcessingStatus.ERROR);
    };

    reader.readAsText(file);
    e.target.value = '';
  };

  const removeDocument = (id: string) => {
    setDocuments(prev => prev.filter(d => d.id !== id));
    if (activeDoc?.id === id) setActiveDoc(null);
  };

  const handleSendMessage = async () => {
    if (!input.trim() || isProcessingAI || documents.length === 0) return;

    const userMessage: ChatMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      content: input,
      timestamp: new Date()
    };

    setMessages(prev => [...prev, userMessage]);
    setInput('');
    setIsProcessingAI(true);

    try {
      const retrievalResult = RAGEngine.retrieveRelevantChunks(input, documents);
      const { chunks, confidence } = retrievalResult;
      
      if (chunks.length === 0) {
        const botMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: "No information found in uploaded documents.",
          groundednessScore: 'low',
          timestamp: new Date(),
          mode: answerMode
        };
        setMessages(prev => [...prev, botMessage]);
      } else {
        const result = await generateGroundedAnswer(input, chunks, answerMode);
        
        const botMessage: ChatMessage = {
          id: crypto.randomUUID(),
          role: 'assistant',
          content: result.answer,
          citations: result.citations,
          groundednessScore: result.answer.includes("No information found") ? 'low' : confidence,
          timestamp: new Date(),
          mode: answerMode
        };
        setMessages(prev => [...prev, botMessage]);
      }
    } catch (error) {
      console.error(error);
      const errorMessage: ChatMessage = {
        id: crypto.randomUUID(),
        role: 'assistant',
        content: "Operational Error: The grounding engine failed to process the retrieved context. Please ensure your project settings are correct.",
        timestamp: new Date()
      };
      setMessages(prev => [...prev, errorMessage]);
    } finally {
      setIsProcessingAI(false);
    }
  };

  const onCitationClick = (msgId: string, citation: Citation, index: number) => {
    setHighlightedCitation({ msgId, index });
    const doc = documents.find(d => d.name === citation.documentName);
    if (doc) {
      setActiveDoc(doc);
    }
    setTimeout(() => setHighlightedCitation(null), 5000);
  };

  const jumpToMessage = (id: string) => {
    const el = messageRefs.current[id];
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      el.classList.add('ring-4', 'ring-blue-100', 'ring-offset-2');
      setTimeout(() => {
        el.classList.remove('ring-4', 'ring-blue-100', 'ring-offset-2');
      }, 2000);
    }
  };

  const historyItems = messages
    .filter(m => m.role === 'user')
    .map((m, idx) => {
      const response = messages[messages.indexOf(m) + 1];
      const usedDocs = response?.citations ? Array.from(new Set(response.citations.map(c => c.documentName))) : [];
      return { ...m, usedDocs };
    })
    .reverse();

  return (
    <div className="flex h-screen bg-slate-50 text-slate-900 overflow-hidden font-sans">
      <aside className="w-80 bg-white border-r border-slate-200 flex flex-col shrink-0 shadow-sm z-20">
        <div className="p-6 border-b border-slate-200 bg-slate-900 text-white shadow-sm">
          <div className="flex items-center gap-2.5 mb-2">
            <div className="p-1.5 bg-blue-500 rounded-lg shadow-inner">
              <Scale className="w-6 h-6 text-white" />
            </div>
            <h1 className="text-xl font-black tracking-tight leading-none">RegAI</h1>
          </div>
          <p className="text-[9px] text-blue-400 font-black uppercase tracking-[0.3em] opacity-80">Regulatory Intelligence v4.0</p>
        </div>

        <div className="flex border-b border-slate-100">
          <button 
            onClick={() => setSidebarTab('vault')}
            className={`flex-1 py-3 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${sidebarTab === 'vault' ? 'bg-slate-50 text-blue-600 border-b-2 border-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
          >
            <Database className="w-3.5 h-3.5" /> Document Vault
          </button>
          <button 
            onClick={() => setSidebarTab('history')}
            className={`flex-1 py-3 text-[10px] font-black uppercase tracking-widest flex items-center justify-center gap-2 transition-all ${sidebarTab === 'history' ? 'bg-slate-50 text-blue-600 border-b-2 border-blue-600' : 'text-slate-400 hover:text-slate-600'}`}
          >
            <History className="w-3.5 h-3.5" /> Session Log
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-6">
          {sidebarTab === 'vault' ? (
            <div>
              <div className="flex items-center justify-between mb-4 px-1">
                <h2 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.15em]">Knowledge Assets</h2>
                <span className="text-[9px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-black border border-slate-200">
                  {documents.length} FILES
                </span>
              </div>
              
              <div className="space-y-2">
                {documents.map(doc => (
                  <div 
                    key={doc.id}
                    onClick={() => doc.status === 'indexed' && setActiveDoc(doc)}
                    className={`group flex items-center justify-between p-3.5 rounded-2xl transition-all border-2 ${
                      activeDoc?.id === doc.id 
                      ? 'bg-blue-50 border-blue-500 shadow-lg shadow-blue-50' 
                      : 'bg-white border-transparent hover:border-slate-200 hover:shadow-md'
                    } ${doc.status !== 'indexed' ? 'cursor-not-allowed opacity-80' : 'cursor-pointer'}`}
                  >
                    <div className="flex items-center gap-3.5 overflow-hidden">
                      <div className={`p-2.5 rounded-xl transition-all ${
                        doc.status === 'failed' ? 'bg-rose-100 text-rose-600' :
                        doc.status === 'processing' ? 'bg-amber-100 text-amber-600' :
                        activeDoc?.id === doc.id ? 'bg-blue-600 text-white scale-110' : 'bg-slate-100 text-slate-500 group-hover:bg-blue-50 group-hover:text-blue-600'
                      }`}>
                        {doc.status === 'processing' ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileText className="w-4 h-4" />}
                      </div>
                      <div className="overflow-hidden">
                        <div className="flex items-center gap-2">
                          <p className={`text-sm font-bold truncate tracking-tight ${activeDoc?.id === doc.id ? 'text-blue-900' : 'text-slate-700'}`}>
                            {doc.name}
                          </p>
                          {doc.status === 'indexed' && <CheckCircle className="w-3 h-3 text-emerald-500 flex-shrink-0" />}
                          {doc.status === 'failed' && <XCircle className="w-3 h-3 text-rose-500 flex-shrink-0" />}
                        </div>
                        <p className={`text-[10px] font-black uppercase tracking-tighter mt-0.5 ${
                          doc.status === 'failed' ? 'text-rose-400' :
                          doc.status === 'processing' ? 'text-amber-400' : 'text-slate-400'
                        }`}>
                          {doc.status === 'processing' ? 'Analyzing Chunks...' : 
                           doc.status === 'failed' ? 'Ingestion Failed' :
                           `${doc.chunks.length} Vectors Indexed`}
                        </p>
                      </div>
                    </div>
                    <button 
                      onClick={(e) => { e.stopPropagation(); removeDocument(doc.id); }}
                      className="opacity-0 group-hover:opacity-100 p-2 hover:bg-rose-50 hover:text-rose-600 rounded-xl transition-all transform hover:rotate-6 active:scale-90"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}

                {documents.length === 0 && (
                  <div className="text-center py-16 px-6 border-2 border-dashed border-slate-200 rounded-[2rem] bg-slate-50/50">
                    <BookOpen className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                    <p className="text-sm text-slate-400 font-black uppercase tracking-tight">Vault is Empty</p>
                    <p className="text-xs text-slate-400 mt-2 leading-relaxed font-medium">Please ingest policy PDFs to enable auditable analysis.</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-4 px-1">
                <h2 className="text-[10px] font-black text-slate-400 uppercase tracking-[0.15em]">Activity Stream</h2>
                <span className="text-[9px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded-md font-black border border-slate-200 uppercase">
                  Audit Path
                </span>
              </div>
              
              <div className="space-y-3">
                {historyItems.map((item, idx) => (
                  <div 
                    key={item.id}
                    onClick={() => jumpToMessage(item.id)}
                    className="group p-4 bg-white border border-slate-100 rounded-[1.5rem] cursor-pointer hover:border-blue-400 hover:shadow-xl hover:shadow-blue-50 transition-all active:scale-[0.98]"
                  >
                    <div className="flex items-start justify-between mb-2">
                      <div className="p-1.5 bg-slate-50 rounded-lg group-hover:bg-blue-50 transition-colors">
                        <Clock className="w-3 h-3 text-slate-400 group-hover:text-blue-600" />
                      </div>
                      <span className="text-[9px] font-black text-slate-300 uppercase tracking-tighter">
                        {item.timestamp.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <p className="text-[11px] font-bold text-slate-800 leading-relaxed mb-3 line-clamp-2 italic">
                      "{item.content}"
                    </p>
                    {item.usedDocs.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 border-t border-slate-50 pt-2.5">
                        {item.usedDocs.map((doc, i) => (
                          <div key={i} className="flex items-center gap-1 px-2 py-0.5 bg-blue-50 text-blue-700 rounded-md text-[8px] font-black uppercase border border-blue-100/50">
                            <FileText className="w-2 h-2" /> {doc}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                {historyItems.length === 0 && (
                  <div className="text-center py-16 px-6 border-2 border-dashed border-slate-200 rounded-[2rem] bg-slate-50/50">
                    <History className="w-12 h-12 text-slate-200 mx-auto mb-4" />
                    <p className="text-sm text-slate-400 font-black uppercase tracking-tight">No History</p>
                    <p className="text-xs text-slate-400 mt-2 leading-relaxed font-medium">Your session queries will be logged here for audit trails.</p>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        <div className="p-5 bg-slate-50 border-t border-slate-200">
          <label className="flex flex-col items-center justify-center w-full h-36 border-2 border-slate-300 border-dashed rounded-[2rem] cursor-pointer hover:bg-white hover:border-blue-500 hover:ring-8 hover:ring-blue-50 transition-all group relative overflow-hidden shadow-inner">
            <div className="flex flex-col items-center justify-center px-4 text-center z-10">
              <div className="p-3 bg-slate-100 rounded-2xl mb-2 transition-all group-hover:bg-blue-600 group-hover:shadow-lg group-hover:scale-110">
                <Upload className={`w-6 h-6 transition-colors ${status !== ProcessingStatus.IDLE && status !== ProcessingStatus.COMPLETED ? 'text-blue-500 animate-bounce' : 'text-slate-500 group-hover:text-white'}`} />
              </div>
              <p className="text-[11px] font-black text-slate-500 group-hover:text-blue-700 uppercase tracking-widest">
                {status === ProcessingStatus.IDLE ? 'Ingest Document' : 
                 status === ProcessingStatus.COMPLETED ? 'Upload Ready' : status}
              </p>
            </div>
            <input type="file" className="hidden" accept=".txt,.md,.pdf" onChange={handleFileUpload} />
          </label>
        </div>
      </aside>

      <main className="flex-1 flex flex-col min-w-0 bg-white shadow-2xl relative z-10 border-r border-slate-100">
        <header className="h-20 flex items-center justify-between px-10 border-b border-slate-100 shrink-0 bg-white/95 backdrop-blur-xl sticky top-0 z-30 shadow-sm">
          <div className="flex items-center gap-4">
            <div className="relative">
              <div className="absolute inset-0 bg-blue-500 rounded-full animate-ping opacity-20"></div>
              <div className="h-2.5 w-2.5 rounded-full bg-blue-600 relative border border-white shadow-sm"></div>
            </div>
            <div>
              <h2 className="text-xs font-black text-slate-900 uppercase tracking-widest">Active Investigation</h2>
              <p className="text-[10px] text-slate-400 font-bold">SESSION SECURE • GROUNDEDNESS ACTIVE</p>
            </div>
          </div>
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-xl border border-emerald-100 text-[10px] font-black shadow-sm">
              <CheckCircle className="w-3.5 h-3.5" /> AUDITABLE TRACEABILITY
            </div>
            <div className="h-6 w-px bg-slate-200"></div>
            <div className="flex items-center gap-4 text-[11px] font-black text-slate-400 uppercase tracking-tighter">
              <span className="flex items-center gap-1.5 hover:text-slate-600 transition-colors cursor-help"><Info className="w-4 h-4" /> ISO READY</span>
            </div>
          </div>
        </header>

        <div ref={scrollRef} className="flex-1 overflow-y-auto p-10 space-y-12 scroll-smooth bg-slate-50/20">
          {messages.length === 0 && (
            <div className="max-w-3xl mx-auto mt-20 text-center">
              <div className="inline-flex p-8 rounded-[3rem] bg-white border border-slate-100 shadow-2xl shadow-blue-100 mb-10 transition-transform hover:scale-105">
                <Search className="w-14 h-14 text-blue-600" />
              </div>
              <h3 className="text-4xl font-black text-slate-900 tracking-tighter mb-4">Regulatory Compliance Engine</h3>
              <p className="text-slate-500 max-w-xl mx-auto leading-relaxed text-base font-medium mb-16">
                Direct semantic mapping between your queries and regulatory text. Every claim is substantiated by hover-viewable source chunks.
              </p>
              
              <div className="grid grid-cols-2 gap-5 mt-10">
                {[
                  "Safety protocols for hazardous environments",
                  "Summary of compliance reporting deadlines",
                  "Internal audit requirements for 2024",
                  "Documentation standards for engineering"
                ].map((q, i) => (
                  <button 
                    key={i}
                    onClick={() => setInput(q)}
                    className="p-6 border border-slate-200 bg-white rounded-3xl text-left text-sm font-black text-slate-700 hover:border-blue-500 hover:bg-blue-50/50 hover:shadow-xl hover:shadow-blue-50 transition-all flex items-center justify-between group"
                  >
                    <span className="truncate pr-4 uppercase tracking-tight">{q}</span>
                    <div className="p-2 bg-slate-50 rounded-xl group-hover:bg-blue-600 group-hover:text-white transition-all">
                      <ChevronRight className="w-4 h-4" />
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {messages.map((m) => {
            const isNoInfoFound = m.content.includes("No information found");
            return (
              <div 
                key={m.id} 
                ref={el => { messageRefs.current[m.id] = el; }}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'} animate-in slide-in-from-bottom-4 duration-500 transition-all rounded-[2.5rem]`}
              >
                <div className={`max-w-[85%] rounded-[2.5rem] p-8 shadow-sm border-2 transition-all ${
                  m.role === 'user' 
                  ? 'bg-slate-900 text-white border-slate-800 shadow-xl' 
                  : isNoInfoFound
                    ? 'bg-amber-50/50 border-amber-200 text-slate-800 shadow-sm'
                    : 'bg-white border-slate-100 text-slate-800'
                }`}>
                  <div className="flex items-center justify-between mb-5">
                    <div className="flex items-center gap-2">
                      <span className={`text-[10px] font-black uppercase tracking-[0.25em] ${m.role === 'user' ? 'text-blue-400' : 'text-slate-400'}`}>
                        {m.role === 'user' ? 'HUMAN INVESTIGATOR' : 'REGAI ANALYSIS CORE'}
                      </span>
                      {m.mode && m.role === 'assistant' && (
                        <span className="text-[8px] bg-slate-100 text-slate-500 px-1.5 py-0.5 rounded-md font-black uppercase tracking-widest border border-slate-200">
                          {m.mode} mode
                        </span>
                      )}
                    </div>
                    {m.role === 'assistant' && m.groundednessScore && (
                      <GroundednessBadge level={m.groundednessScore} />
                    )}
                  </div>
                  
                  {m.role === 'assistant' ? (
                    <div className="flex items-start gap-4">
                      {isNoInfoFound && (
                        <div className="p-2 bg-amber-100 text-amber-600 rounded-xl shrink-0 mt-1">
                          <FileSearch className="w-5 h-5" />
                        </div>
                      )}
                      <div className="flex-1">
                        <GroundedResponse 
                          content={m.content} 
                          citations={m.citations} 
                          highlightedIndex={highlightedCitation?.msgId === m.id ? highlightedCitation.index : null}
                          onCitationClick={(citation, idx) => onCitationClick(m.id, citation, idx)}
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="text-base leading-relaxed font-bold tracking-tight">{m.content}</div>
                  )}
                  
                  {m.citations && m.citations.length > 0 && (
                    <div className="mt-10 pt-8 border-t border-slate-100">
                      <div className="flex items-center gap-3 mb-6">
                        <div className="p-1.5 bg-blue-50 rounded-lg">
                          <Database className="w-4 h-4 text-blue-600" />
                        </div>
                        <p className="text-[10px] font-black text-slate-400 uppercase tracking-[0.2em]">Verified Evidence Matrix</p>
                        <div className="h-px flex-1 bg-slate-100"></div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {m.citations.map((c, i) => {
                          const isHighlighted = highlightedCitation?.msgId === m.id && highlightedCitation.index === i;
                          return (
                            <div 
                              key={i} 
                              className={`group relative flex flex-col gap-3 p-5 rounded-[1.5rem] border-2 transition-all cursor-default ${
                                isHighlighted 
                                ? 'bg-blue-50 border-blue-500 ring-8 ring-blue-50 scale-[1.03] shadow-lg' 
                                : 'bg-white border-slate-100 hover:border-slate-300 hover:shadow-xl'
                              }`}
                            >
                              <div className="flex items-center justify-between">
                                <div className="flex items-center gap-3">
                                  <span className={`w-7 h-7 flex items-center justify-center rounded-xl text-[11px] font-black transition-all ${isHighlighted ? 'bg-blue-600 text-white shadow-lg rotate-6' : 'bg-slate-100 text-slate-600'}`}>
                                    {i + 1}
                                  </span>
                                  <div>
                                    <span className="text-[11px] font-black text-slate-900 truncate max-w-[120px] block leading-none uppercase tracking-tight">{c.documentName}</span>
                                    {c.pageNumber && <span className="text-[9px] text-slate-400 font-black uppercase mt-1 block">PAGE {c.pageNumber}</span>}
                                  </div>
                                </div>
                                <button 
                                  onClick={() => onCitationClick(m.id, c, i)}
                                  className="p-2 text-slate-300 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all hover:rotate-12 active:scale-90"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                </button>
                              </div>
                              <div className="relative">
                                <p className="text-[11px] text-slate-500 leading-relaxed italic line-clamp-3 pl-4 border-l-3 border-slate-100 group-hover:border-blue-400 transition-colors font-medium">
                                  "{c.textSnippet}"
                                </p>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}

          {isProcessingAI && (
            <div className="flex justify-start">
              <div className="bg-white border-2 border-slate-100 rounded-[2.5rem] p-8 max-w-[80%] shadow-lg">
                <div className="flex items-center gap-5">
                  <div className="flex gap-2">
                    <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-bounce"></div>
                    <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-bounce [animation-delay:-.3s]"></div>
                    <div className="w-2.5 h-2.5 bg-blue-600 rounded-full animate-bounce [animation-delay:-.5s]"></div>
                  </div>
                  <span className="text-[11px] text-slate-500 font-black uppercase tracking-[0.2em]">Cross-referencing indices...</span>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="p-10 bg-white border-t border-slate-100 sticky bottom-0 z-30 shadow-[0_-10px_40px_rgba(0,0,0,0.02)]">
          <div className="max-w-4xl mx-auto">
            <div className="flex items-center justify-center gap-2 mb-4 animate-in slide-in-from-bottom-2 duration-300">
              {[
                { id: 'exact' as AnswerType, label: 'Exact Answer', icon: <Zap className="w-3.5 h-3.5" /> },
                { id: 'summary' as AnswerType, label: 'Summary', icon: <AlignLeft className="w-3.5 h-3.5" /> },
                { id: 'clauses' as AnswerType, label: 'Clauses', icon: <LayoutList className="w-3.5 h-3.5" /> }
              ].map((mode) => (
                <button
                  key={mode.id}
                  onClick={() => setAnswerMode(mode.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-[10px] font-black uppercase tracking-widest transition-all border-2 ${
                    answerMode === mode.id 
                    ? 'bg-blue-600 text-white border-blue-600 shadow-lg shadow-blue-100 scale-105' 
                    : 'bg-white text-slate-400 border-slate-100 hover:border-slate-300'
                  }`}
                >
                  {mode.icon} {mode.label}
                </button>
              ))}
            </div>

            <div className="relative group">
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleSendMessage()}
                placeholder={documents.some(d => d.status === 'indexed') ? "Ask a regulatory question..." : "Please wait for documents to be indexed..."}
                disabled={!documents.some(d => d.status === 'indexed') || isProcessingAI}
                className="w-full pl-8 pr-20 py-6 bg-slate-100 border-3 border-transparent rounded-[2rem] focus:ring-0 focus:border-blue-500 focus:bg-white transition-all text-base font-bold outline-none disabled:opacity-50 shadow-inner group-hover:shadow-2xl group-hover:shadow-blue-50/50"
              />
              <button
                onClick={handleSendMessage}
                disabled={!input.trim() || isProcessingAI || !documents.some(d => d.status === 'indexed')}
                className="absolute right-3.5 top-3.5 bottom-3.5 px-6 bg-slate-900 text-white rounded-[1.5rem] hover:bg-blue-600 disabled:bg-slate-200 transition-all shadow-xl active:scale-95 flex items-center justify-center gap-2 font-black uppercase text-xs tracking-widest overflow-hidden group/btn"
              >
                <span className="relative z-10">ANALYZE</span>
                <Send className="w-5 h-5 relative z-10 group-hover/btn:translate-x-1 transition-transform" />
              </button>
            </div>
            <div className="flex items-center justify-between mt-5 px-6">
              <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest flex items-center gap-2.5">
                <ShieldCheck className="w-4 h-4 text-blue-500" /> SECURE GROUNDED ANALYSIS
              </p>
              <div className="flex items-center gap-5">
                 <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest flex items-center gap-2">
                   <AlertCircle className="w-4 h-4 text-amber-500" /> VERIFY CRITICAL FINDINGS
                 </span>
              </div>
            </div>
          </div>
        </div>
      </main>

      {activeDoc && (
        <aside className="w-[34rem] bg-white border-l border-slate-200 overflow-y-auto animate-in slide-in-from-right duration-700 flex flex-col z-20 shadow-[-20px_0_50px_rgba(0,0,0,0.05)]">
           <div className="p-8 border-b border-slate-100 bg-white sticky top-0 z-40">
             <div className="flex items-center justify-between mb-5">
               <div className="flex-1 min-w-0 pr-4">
                 <h3 className="text-xl font-black text-slate-900 truncate tracking-tight uppercase leading-none">{activeDoc.name}</h3>
                 <p className="text-[10px] text-slate-400 font-black uppercase tracking-widest mt-2">Active Source Document</p>
               </div>
               <button onClick={() => setActiveDoc(null)} className="p-3 bg-slate-50 hover:bg-slate-100 rounded-[1.25rem] transition-all border border-slate-100 active:scale-90 shadow-sm">
                 <ChevronRight className="w-6 h-6 rotate-180 text-slate-400" />
               </button>
             </div>
             <div className="flex items-center gap-3">
               <div className="flex items-center gap-2 px-4 py-1.5 bg-blue-600 text-white rounded-xl text-[10px] font-black uppercase tracking-widest shadow-lg shadow-blue-100">
                 <Scale className="w-3.5 h-3.5" /> AUDIT READY
               </div>
               <div className="h-4 w-px bg-slate-200"></div>
               <span className="text-[10px] text-slate-400 font-black uppercase tracking-widest">INGESTED: {activeDoc.uploadDate.toLocaleDateString()}</span>
             </div>
           </div>
           
           <div className="p-8 space-y-6 flex-1 bg-slate-50/20">
             <div className="bg-white p-7 rounded-[2.5rem] border-2 border-slate-100 shadow-sm mb-8 relative overflow-hidden group border-l-8 border-l-blue-500">
               <div className="absolute top-0 right-0 w-32 h-32 bg-blue-50/30 rounded-full -mr-16 -mt-16 transition-transform group-hover:scale-125"></div>
               <h4 className="text-[10px] font-black text-slate-400 uppercase tracking-widest mb-4 flex items-center gap-2.5">
                 <Database className="w-4 h-4 text-blue-500" /> SEMANTIC MAPPING STATS
               </h4>
               <p className="text-sm text-slate-700 leading-relaxed font-bold tracking-tight">
                 Successfully mapped {activeDoc.chunks.length} high-density vector chunks. Data integrity verified for regulatory cross-referencing.
               </p>
             </div>

             <div className="space-y-5">
               {activeDoc.chunks.map((chunk, idx) => (
                 <div key={chunk.id} className="p-7 bg-white rounded-[2rem] border-2 border-slate-50 shadow-sm hover:border-blue-500 hover:shadow-2xl transition-all group relative overflow-hidden">
                   <div className="flex items-center justify-between mb-5 pb-4 border-b border-slate-50">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 flex items-center justify-center bg-slate-50 rounded-2xl text-[11px] font-black text-slate-400 group-hover:bg-blue-600 group-hover:text-white transition-all group-hover:rotate-3 shadow-inner">
                          {idx + 1}
                        </div>
                        <div>
                          <p className="text-[10px] font-black text-slate-900 uppercase tracking-tight leading-none group-hover:text-blue-600 transition-colors">Chunk Signature</p>
                          <p className="text-[9px] text-slate-400 font-bold uppercase tracking-widest mt-1.5">{chunk.metadata.section}</p>
                        </div>
                      </div>
                      <div className="px-3 py-1.5 bg-slate-900 text-white rounded-xl text-[10px] font-black shadow-lg">
                        P.{chunk.metadata.pageNumber}
                      </div>
                   </div>
                   <div className="relative">
                     <p className="text-xs text-slate-700 leading-relaxed italic font-medium pr-2">
                       "{chunk.text}"
                     </p>
                   </div>
                   <div className="mt-5 flex justify-end opacity-0 group-hover:opacity-100 transition-all translate-y-2 group-hover:translate-y-0">
                     <div className="px-3 py-1 bg-emerald-50 text-emerald-600 rounded-lg text-[9px] font-black uppercase tracking-[0.2em] flex items-center gap-1.5 shadow-sm border border-emerald-100">
                       <ShieldCheck className="w-3.5 h-3.5" /> SECURE VECTOR
                     </div>
                   </div>
                 </div>
               ))}
             </div>
           </div>
        </aside>
      )}
    </div>
  );
};

export default App;
