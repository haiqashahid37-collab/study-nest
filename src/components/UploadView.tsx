import React, { useState, useRef, useEffect } from 'react';
import {
  UploadCloud,
  FileText,
  Camera,
  AlertCircle,
  Sparkles,
  Layers,
  Settings2,
  Flame,
  BookOpen,
  GraduationCap,
  Award,
  Check,
  X,
  Plus,
  Trash2,
} from 'lucide-react';
import { DifficultyLevel, ExamStyle, StudyMaterial, MCQ } from '../types';
import { ApiFileInput } from '../services/api';

export type GenerationMode = 'mcqs' | 'flashcards' | 'both';

export interface PhotoCaptureItem {
  id: string;
  name: string;
  dataUrl: string;
  size: number;
}

export interface GenerationRequest {
  title: string;
  fileName: string;
  fileType: 'pdf' | 'image' | 'text';
  fileSize: number;
  previewUrl?: string;
  pastedText: string;
  files: ApiFileInput[];
  generationMode: GenerationMode;
  numQuestions: number;
  numFlashcards: number;
  level: DifficultyLevel;
  examStyle: ExamStyle;
  topicFocus: string;
}

export interface BackgroundGenerationJob {
  id: string;
  title: string;
  mode: GenerationMode;
  status: 'extracting' | 'generating' | 'completed' | 'error';
  progressMsg: string;
  progressPct: number;
  errorMsg?: string;
  material?: StudyMaterial;
  mcqs?: MCQ[];
}

interface UploadViewProps {
  initialGenerationMode?: GenerationMode;
  activeJob: BackgroundGenerationJob | null;
  onStartGeneration: (request: GenerationRequest) => void;
  onOpenGeneratedQuiz: (mcqs: MCQ[], material: StudyMaterial) => void;
  onOpenGeneratedFlashcards: (material: StudyMaterial) => void;
  onDismissJob: () => void;
}

const MAX_PHOTOS = 5;

export const UploadView: React.FC<UploadViewProps> = ({
  initialGenerationMode = 'both',
  activeJob,
  onStartGeneration,
  onOpenGeneratedQuiz,
  onOpenGeneratedFlashcards,
  onDismissJob,
}) => {
  // Single file upload state (PDF or single image)
  const [file, setFile] = useState<File | null>(null);
  const [filePreview, setFilePreview] = useState<string | null>(null);
  const [fileBase64, setFileBase64] = useState<string | null>(null);

  // Multi-photo state (1 to 5 photos in Take Photo mode)
  const [photoItems, setPhotoItems] = useState<PhotoCaptureItem[]>([]);

  // Text input state
  const [pastedText, setPastedText] = useState<string>('');
  const [uploadMode, setUploadMode] = useState<'file' | 'photo' | 'text'>('file');

  // Camera state
  const [isCameraActive, setIsCameraActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string>('');
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraCaptureInputRef = useRef<HTMLInputElement>(null);

  // Generator Options
  const [generationMode, setGenerationMode] = useState<GenerationMode>(initialGenerationMode);
  const [numQuestions, setNumQuestions] = useState<number>(10);
  const [numFlashcards, setNumFlashcards] = useState<number>(10);
  const [level, setLevel] = useState<DifficultyLevel>('Easy');
  const [examStyle, setExamStyle] = useState<ExamStyle>('General Academic');
  const [topicFocus, setTopicFocus] = useState<string>('');
  const [validationError, setValidationError] = useState<string>('');

  const isJobRunning = activeJob?.status === 'extracting' || activeJob?.status === 'generating';

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setIsCameraActive(false);
  };

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, []);

  useEffect(() => {
    if (uploadMode !== 'photo') {
      stopCamera();
    }
  }, [uploadMode]);

  const compressImageDataUrl = (
    dataUrl: string,
    maxDim = 1400,
    quality = 0.82
  ): Promise<string> =>
    new Promise((resolve) => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const width = Math.round(img.width * scale);
        const height = Math.round(img.height * scale);
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(dataUrl);
          return;
        }
        ctx.drawImage(img, 0, 0, width, height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    });

  const startCamera = async () => {
    if (photoItems.length >= MAX_PHOTOS) {
      setCameraError(`Maximum ${MAX_PHOTOS} photos reached. Remove a photo to capture another.`);
      return;
    }
    setCameraError('');
    setValidationError('');

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setCameraError('Live camera is unavailable here. Use "Add Photos (up to 5)" below.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setIsCameraActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
        }
      }, 50);
    } catch (err: any) {
      console.warn('Camera permission or device error:', err);
      setCameraError(
        'Camera access was blocked or unavailable. You can still use "Add Photos (up to 5)" below.'
      );
      setIsCameraActive(false);
    }
  };

  const capturePhotoFromVideo = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) return;
    if (photoItems.length >= MAX_PHOTOS) {
      stopCamera();
      return;
    }

    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 1400 / Math.max(video.videoWidth, video.videoHeight));
    canvas.width = Math.round(video.videoWidth * scale);
    canvas.height = Math.round(video.videoHeight * scale);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
    const nextIndex = photoItems.length + 1;

    const newItem: PhotoCaptureItem = {
      id: 'photo_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6),
      name: `Page ${nextIndex}.jpg`,
      dataUrl,
      size: Math.round((dataUrl.length * 3) / 4),
    };

    const nextCount = photoItems.length + 1;
    setPhotoItems((prev) => [...prev.slice(0, MAX_PHOTOS - 1), newItem]);
    setValidationError('');

    if (nextCount >= MAX_PHOTOS) {
      stopCamera();
    }
  };

  const handleMultiPhotoFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const availableSlots = MAX_PHOTOS - photoItems.length;
    if (availableSlots <= 0) {
      setValidationError(`You can attach up to ${MAX_PHOTOS} photos at a time.`);
      return;
    }

    const selected = Array.from(fileList).filter((f) => f.type.startsWith('image/'));
    if (selected.length === 0) {
      setValidationError('Please select JPG, PNG, or WebP image files.');
      return;
    }

    const filesToProcess = selected.slice(0, availableSlots);
    if (selected.length > availableSlots) {
      setValidationError(`Only the first ${availableSlots} photo(s) were added (max ${MAX_PHOTOS} total).`);
    } else {
      setValidationError('');
    }

    const processed: PhotoCaptureItem[] = await Promise.all(
      filesToProcess.map(
        (f, idx) =>
          new Promise<PhotoCaptureItem>((resolve) => {
            const reader = new FileReader();
            reader.onload = async (ev) => {
              const raw = ev.target?.result as string;
              const compressed = await compressImageDataUrl(raw, 1400, 0.82);
              resolve({
                id: 'photo_' + Date.now().toString(36) + '_' + idx + '_' + Math.random().toString(36).slice(2, 5),
                name: f.name || `Page ${photoItems.length + idx + 1}.jpg`,
                dataUrl: compressed,
                size: Math.round((compressed.length * 3) / 4),
              });
            };
            reader.readAsDataURL(f);
          })
      )
    );

    setPhotoItems((prev) => [...prev, ...processed].slice(0, MAX_PHOTOS));
  };

  const removePhotoItem = (id: string) => {
    setPhotoItems((prev) => prev.filter((item) => item.id !== id));
    setCameraError('');
  };

  // Sample material presets for instant 1-click test
  const samplePresets = [
    {
      title: 'Cellular Respiration & Bioenergetics',
      exam: 'Exam' as ExamStyle,
      level: 'Difficult' as DifficultyLevel,
      badge: 'bg-[#FEF3C7] text-[#B45309]',
      text: `Cellular respiration is a metabolic pathway that breaks down glucose and produces ATP. The stages include glycolysis, pyruvate oxidation, Krebs cycle, and oxidative phosphorylation.
Glycolysis occurs in the cytosol (anaerobic): yields 2 net ATP, 2 NADH, 2 pyruvate via substrate-level phosphorylation.
Pyruvate oxidation occurs in mitochondrial matrix via Pyruvate Dehydrogenase: converts 2 pyruvate into 2 Acetyl-CoA, releasing 2 CO2 and reducing 2 NAD+ to NADH.
Krebs Cycle (Mitochondrial Matrix): Acetyl-CoA (2C) + Oxaloacetate (4C) forms Citrate (6C). 2 turns yield 6 NADH, 2 FADH2, 2 ATP, 4 CO2.
Oxidative Phosphorylation: ETC in inner mitochondrial membrane pumps H+ to intermembrane space. Oxygen is the final electron acceptor forming H2O. Cyanide inhibits Complex IV (cytochrome c oxidase), halting ATP synthesis.
Fermentation: Regenerates NAD+ from NADH so glycolysis can continue under anaerobic conditions.`,
    },
    {
      title: 'Separation of Powers & Constitutional Checks',
      exam: 'School Boards' as ExamStyle,
      level: 'Hard' as DifficultyLevel,
      badge: 'bg-[#FDECE6] text-[#B45339]',
      text: `The doctrine of Separation of Powers, formulated by Baron de Montesquieu in 'The Spirit of the Laws' (1748), posits that tyrannical governance is prevented by partitioning state power into three distinct branches: Executive, Legislative, and Judiciary.
Under strict separation, no organ exercises the functions of another. However, modern constitutional democracies, such as the US system, temper strict separation with an elaborate mechanism of Checks and Balances: Presidential veto of congressional bills, Senate ratification of judicial appointments and treaties, and Supreme Court Judicial Review (established in Marbury v. Madison, 1803).
In parliamentary democracies (e.g. Westminster model), there is an organic fusion of powers between Executive and Legislature, with the Cabinet drawn directly from and accountable to Parliament. The Judiciary remains strictly independent through tenure protection.`,
    },
    {
      title: 'Cognitive Neuroscience & Synaptic Plasticity',
      exam: 'General Academic' as ExamStyle,
      level: 'Scenario Based' as DifficultyLevel,
      badge: 'bg-[#F1EDF5] text-[#6D5D7A]',
      text: `Long-Term Potentiation (LTP) is a persistent strengthening of synapses based on recent patterns of activity, considered the primary cellular model for synaptic plasticity and memory formation in the hippocampus (specifically the CA1 region).
Induction of classic LTP requires activation of NMDA (N-methyl-D-aspartate) glutamate receptors. Under resting membrane potentials, NMDA receptor channels are blocked by extracellular magnesium (Mg2+) ions.
Strong depolarization mediated by AMPA receptor sodium (Na+) influx expels the Mg2+ block, allowing calcium (Ca2+) influx through the NMDA channel.
Elevated intracellular Ca2+ activates calcium/calmodulin-dependent protein kinase II (CaMKII) and Protein Kinase C (PKC), which phosphorylate existing AMPA receptors (increasing ion conductance) and recruit additional AMPA receptors from intracellular storage pools into the postsynaptic density (early-phase LTP).
Late-phase LTP requires gene transcription and de novo protein synthesis regulated by CREB (cAMP response element-binding protein).`,
    },
  ];

  const handleFileSelect = (selectedFile: File) => {
    if (!selectedFile) return;

    const validTypes = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
    if (!validTypes.includes(selectedFile.type)) {
      setValidationError('Please upload a PDF document or JPG/PNG image.');
      return;
    }

    if (selectedFile.size > 25 * 1024 * 1024) {
      setValidationError('File size exceeds 25MB limit. Please upload a smaller document.');
      return;
    }

    setFile(selectedFile);
    setValidationError('');

    const reader = new FileReader();
    reader.onload = async (e) => {
      const result = e.target?.result as string;
      if (selectedFile.type.startsWith('image/')) {
        const optimized =
          selectedFile.size > 450 * 1024 ? await compressImageDataUrl(result, 1400, 0.82) : result;
        setFileBase64(optimized);
        setFilePreview(optimized);
      } else {
        setFileBase64(result);
        setFilePreview(null);
      }
    };
    reader.readAsDataURL(selectedFile);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileSelect(e.dataTransfer.files[0]);
    }
  };

  const handleSubmit = () => {
    setValidationError('');
    if (isJobRunning) return;

    const studyText = pastedText.trim();

    if (uploadMode === 'file') {
      if (!file || !fileBase64) {
        setValidationError('Please select a file to upload or switch to Take Photo / Paste Text.');
        return;
      }
      stopCamera();
      onStartGeneration({
        title: file.name.replace(/\.[^/.]+$/, ''),
        fileName: file.name,
        fileType: file.type === 'application/pdf' ? 'pdf' : 'image',
        fileSize: file.size,
        previewUrl: filePreview || undefined,
        pastedText: '',
        files: [{ fileData: fileBase64, mimeType: file.type || 'image/jpeg', fileName: file.name }],
        generationMode,
        numQuestions,
        numFlashcards,
        level,
        examStyle,
        topicFocus,
      });
      return;
    }

    if (uploadMode === 'photo') {
      if (photoItems.length === 0) {
        setValidationError('Please capture or choose 1 to 5 photos of your study material first.');
        return;
      }
      stopCamera();
      const totalSize = photoItems.reduce((sum, p) => sum + p.size, 0);
      const label =
        photoItems.length === 1
          ? 'Captured Study Photo'
          : `Captured Notes (${photoItems.length} Pages)`;

      onStartGeneration({
        title: label,
        fileName: `${photoItems.length} Photo${photoItems.length > 1 ? 's' : ''}`,
        fileType: 'image',
        fileSize: totalSize,
        previewUrl: photoItems[0].dataUrl,
        pastedText: '',
        files: photoItems.map((p) => ({
          fileData: p.dataUrl,
          mimeType: 'image/jpeg',
          fileName: p.name,
        })),
        generationMode,
        numQuestions,
        numFlashcards,
        level,
        examStyle,
        topicFocus,
      });
      return;
    }

    // Text mode
    if (!studyText) {
      setValidationError('Please enter or paste study text.');
      return;
    }

    onStartGeneration({
      title: topicFocus.trim() || 'Custom Study Notes',
      fileName: 'Custom Study Notes',
      fileType: 'text',
      fileSize: studyText.length,
      pastedText: studyText,
      files: [],
      generationMode,
      numQuestions,
      numFlashcards,
      level,
      examStyle,
      topicFocus,
    });
  };

  const loadSamplePreset = (preset: (typeof samplePresets)[0]) => {
    setUploadMode('text');
    setPastedText(preset.text);
    setExamStyle(preset.exam);
    setLevel(preset.level);
    setValidationError('');
  };

  const difficultyOptions: {
    id: DifficultyLevel;
    label: string;
    sub: string;
    desc: string;
    activeClass: string;
    badgeClass: string;
  }[] = [
    {
      id: 'Easy',
      label: 'Easy',
      sub: 'Recall',
      desc: 'Direct definitions & core facts',
      activeClass: 'bg-[#EBF3ED] border-[#4E7A58] ring-1 ring-[#4E7A58]/30',
      badgeClass: 'bg-[#4E7A58] text-white',
    },
    {
      id: 'Difficult',
      label: 'Difficult',
      sub: 'Concepts',
      desc: 'Why/how & idea comparisons',
      activeClass: 'bg-[#FEF3C7] border-[#D97706] ring-1 ring-[#D97706]/30',
      badgeClass: 'bg-[#D97706] text-white',
    },
    {
      id: 'Hard',
      label: 'Hard',
      sub: 'Tricky',
      desc: 'Multi-step, NOT/EXCEPT & traps',
      activeClass: 'bg-[#FDECE6] border-[#C86D51] ring-1 ring-[#C86D51]/30',
      badgeClass: 'bg-[#C86D51] text-white',
    },
    {
      id: 'Scenario Based',
      label: 'Scenario Based',
      sub: 'Applied',
      desc: 'Real cases & problem solving',
      activeClass: 'bg-[#F1EDF5] border-[#6D5D7A] ring-1 ring-[#6D5D7A]/30',
      badgeClass: 'bg-[#6D5D7A] text-white',
    },
    {
      id: 'Mixed',
      label: 'Mixed',
      sub: 'Balanced',
      desc: 'Blend of all difficulty tiers',
      activeClass: 'bg-[#FEF7E6] border-[#B08D57] ring-1 ring-[#B08D57]/30',
      badgeClass: 'bg-[#B08D57] text-white',
    },
  ];

  const examStyleOptions: {
    id: ExamStyle;
    label: string;
    sub: string;
    icon: React.ComponentType<{ className?: string }>;
    accent: string;
  }[] = [
    {
      id: 'General Academic',
      label: 'General Academic',
      sub: 'University & coursework',
      icon: BookOpen,
      accent: 'text-[#4E7A58] bg-[#EBF3ED]',
    },
    {
      id: 'School Boards',
      label: 'School Boards',
      sub: 'Curriculum & board pattern',
      icon: GraduationCap,
      accent: 'text-[#B45309] bg-[#FEF3C7]',
    },
    {
      id: 'Exam',
      label: 'Exam',
      sub: 'Competitive & high-yield',
      icon: Award,
      accent: 'text-[#6D5D7A] bg-[#F1EDF5]',
    },
  ];

  const displayedError =
    validationError || (activeJob?.status === 'error' ? activeJob.errorMsg : '');

  return (
    <div className="max-w-4xl mx-auto space-y-6 pb-16">
      {/* Elite Gradient Editorial Header */}
      <div className="rounded-3xl bg-gradient-to-br from-white via-[#FFFDF9] to-[#FEF7E6] border border-[#E8DCC8] p-6 sm:p-7 shadow-xs relative overflow-hidden">
        <div className="absolute -top-10 -right-10 w-36 h-36 rounded-full bg-[#FEF3C7]/70 blur-2xl pointer-events-none" />
        <div className="absolute -bottom-10 left-20 w-32 h-32 rounded-full bg-[#EBF3ED]/70 blur-2xl pointer-events-none" />
        <div className="relative z-10">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FEF3C7] text-[#B45309] text-[11px] font-bold uppercase tracking-wider mb-2">
            <Sparkles className="w-3.5 h-3.5" />
            AI Study Studio
          </span>
          <h1 className="font-serif-heading text-3xl font-bold text-[#3B2F2F]">
            Upload, Snap &amp; Generate Study Material
          </h1>
          <p className="text-sm text-[#7A6A5A] mt-1">
            Turn PDFs, up to 5 note photos, or pasted text into MCQs and flashcards—runs smoothly even if you switch tabs.
          </p>
        </div>
      </div>

      {/* Preset Quick-Picks */}
      <div className="p-4 rounded-2xl bg-white border border-[#E8DCC8] shadow-2xs space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold text-[#3B2F2F] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#D97706]" />
            Try with Sample Study Material (1-Click Test)
          </span>
          <span className="text-[11px] text-[#7A6A5A]">No upload required</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {samplePresets.map((preset, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => loadSamplePreset(preset)}
              className="text-left p-3 rounded-xl bg-[#FAF6EF]/70 hover:bg-white border border-[#E8DCC8]/80 hover:border-[#B08D57] hover:shadow-2xs transition-all group cursor-pointer"
            >
              <div className="flex items-center justify-between text-[11px] font-semibold mb-1.5">
                <span className="text-[#B08D57]">{preset.exam}</span>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${preset.badge}`}>
                  {preset.level}
                </span>
              </div>
              <p className="text-xs font-semibold text-[#3B2F2F] line-clamp-1 group-hover:text-[#B08D57] transition-colors">
                {preset.title}
              </p>
            </button>
          ))}
        </div>
      </div>

      {/* Main Generator Card */}
      <div className="rounded-3xl bg-white border border-[#E8DCC8] p-6 sm:p-7 shadow-xs space-y-6">
        {/* Source Switcher Tabs */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E8DCC8]/60 pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setUploadMode('file')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                uploadMode === 'file'
                  ? 'bg-gradient-to-r from-[#B08D57] to-[#D97706] text-white shadow-xs'
                  : 'bg-[#FAF6EF] text-[#7A6A5A] hover:text-[#3B2F2F] border border-[#E8DCC8]/70'
              }`}
            >
              <UploadCloud className="w-3.5 h-3.5" />
              Upload PDF or Image
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('photo')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                uploadMode === 'photo'
                  ? 'bg-gradient-to-r from-[#4E7A58] to-[#3B6345] text-white shadow-xs'
                  : 'bg-[#EBF3ED]/60 text-[#4E7A58] hover:bg-[#EBF3ED] border border-[#4E7A58]/20'
              }`}
            >
              <Camera className="w-3.5 h-3.5" />
              Take Photos ({photoItems.length}/{MAX_PHOTOS})
            </button>
            <button
              type="button"
              onClick={() => setUploadMode('text')}
              className={`px-4 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer flex items-center gap-1.5 ${
                uploadMode === 'text'
                  ? 'bg-gradient-to-r from-[#6D5D7A] to-[#584A63] text-white shadow-xs'
                  : 'bg-[#F1EDF5]/60 text-[#6D5D7A] hover:bg-[#F1EDF5] border border-[#6D5D7A]/20'
              }`}
            >
              <FileText className="w-3.5 h-3.5" />
              Paste Study Text
            </button>
          </div>

          <span className="text-[11px] font-medium px-2.5 py-1 rounded-lg bg-[#FAF6EF] text-[#7A6A5A] border border-[#E8DCC8]">
            {uploadMode === 'photo' ? `Up to ${MAX_PHOTOS} photos` : 'Max 25MB'}
          </span>
        </div>

        {/* Source Input Area */}
        {uploadMode === 'file' ? (
          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
            className={`border-2 border-dashed rounded-2xl p-8 text-center transition-all cursor-pointer flex flex-col items-center justify-center min-h-[210px] ${
              file
                ? 'border-[#B08D57] bg-[#FEF7E6]/40'
                : 'border-[#E8DCC8] hover:border-[#B08D57]/70 bg-gradient-to-b from-[#FAF6EF]/40 to-white'
            }`}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,image/png,image/jpeg,image/jpg,image/webp"
              onChange={(e) => e.target.files && handleFileSelect(e.target.files[0])}
              className="hidden"
            />

            {file ? (
              <div className="flex flex-col items-center gap-3">
                {filePreview ? (
                  <img
                    src={filePreview}
                    alt="Preview"
                    className="w-28 h-28 object-cover rounded-xl border-2 border-[#B08D57]/40 shadow-sm"
                  />
                ) : (
                  <div className="w-16 h-16 rounded-2xl bg-[#FEF3C7] text-[#B45309] flex items-center justify-center shadow-xs">
                    <FileText className="w-8 h-8" />
                  </div>
                )}
                <div className="text-center">
                  <p className="text-sm font-semibold text-[#3B2F2F]">{file.name}</p>
                  <p className="text-xs text-[#7A6A5A]">
                    {(file.size / (1024 * 1024)).toFixed(2)} MB • Ready to analyze
                  </p>
                </div>
                <span className="text-xs text-[#B08D57] font-semibold underline">
                  Click to replace file
                </span>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2.5">
                <div className="w-14 h-14 rounded-2xl bg-[#FEF3C7] border border-[#F5D0A9] text-[#D97706] flex items-center justify-center shadow-xs">
                  <UploadCloud className="w-7 h-7" />
                </div>
                <p className="text-sm font-semibold text-[#3B2F2F]">
                  Drag &amp; drop your PDF or image here
                </p>
                <p className="text-xs text-[#7A6A5A]">
                  Supports textbook chapters, lecture slides, scanned notes (PDF, JPG, PNG)
                </p>
                <button
                  type="button"
                  className="mt-1 px-4 py-2 rounded-xl bg-white border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F] hover:bg-[#FAF6EF] shadow-2xs transition-all"
                >
                  Browse Files
                </button>
              </div>
            )}
          </div>
        ) : uploadMode === 'photo' ? (
          <div className="border-2 border-dashed border-[#4E7A58]/40 rounded-2xl p-6 bg-gradient-to-b from-[#EBF3ED]/30 to-white min-h-[250px] flex flex-col items-center justify-center space-y-4">
            <input
              ref={cameraCaptureInputRef}
              type="file"
              accept="image/*"
              multiple
              onChange={(e) => {
                if (e.target.files) {
                  stopCamera();
                  handleMultiPhotoFiles(e.target.files);
                  e.target.value = '';
                }
              }}
              className="hidden"
            />

            {isCameraActive ? (
              <div className="w-full max-w-lg space-y-3 flex flex-col items-center">
                <div className="w-full flex items-center justify-between text-xs font-semibold text-[#4E7A58]">
                  <span>Snap multiple pages (3–5 recommended)</span>
                  <span>
                    {photoItems.length} / {MAX_PHOTOS} captured
                  </span>
                </div>
                <div className="relative w-full aspect-video rounded-2xl overflow-hidden bg-black border-2 border-[#4E7A58] shadow-sm">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={capturePhotoFromVideo}
                    disabled={photoItems.length >= MAX_PHOTOS}
                    className="px-5 py-2.5 rounded-xl bg-[#4E7A58] hover:bg-[#3F6648] disabled:opacity-50 text-white text-xs font-semibold shadow-xs flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    {photoItems.length === 0
                      ? 'Capture Photo 1'
                      : `Capture Next (${photoItems.length}/${MAX_PHOTOS})`}
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="px-4 py-2.5 rounded-xl bg-white border border-[#E8DCC8] text-xs font-semibold text-[#3B2F2F] hover:bg-[#FAF6EF] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-[#4E7A58]" />
                    Done Capturing
                  </button>
                </div>
              </div>
            ) : photoItems.length === 0 ? (
              <div className="flex flex-col items-center text-center gap-3 max-w-md">
                <div className="w-14 h-14 rounded-2xl bg-[#EBF3ED] border border-[#4E7A58]/30 text-[#4E7A58] flex items-center justify-center shadow-xs">
                  <Camera className="w-7 h-7" />
                </div>
                <div>
                  <p className="text-sm font-semibold text-[#3B2F2F]">
                    Snap or upload 3–5 photos of your notebook or textbook pages
                  </p>
                  <p className="text-xs text-[#7A6A5A] mt-1">
                    Capture multiple pages consecutively or select up to {MAX_PHOTOS} photos at once.
                  </p>
                </div>

                {cameraError && (
                  <p className="text-xs text-[#9E4C4C] bg-[#F9EEEE] border border-[#9E4C4C]/30 px-3 py-2 rounded-xl">
                    {cameraError}
                  </p>
                )}

                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={startCamera}
                    className="px-5 py-2.5 rounded-xl bg-[#4E7A58] hover:bg-[#3F6648] text-white text-xs font-semibold shadow-xs transition-all flex items-center gap-2 cursor-pointer"
                  >
                    <Camera className="w-4 h-4" />
                    Open Camera
                  </button>
                  <button
                    type="button"
                    onClick={() => cameraCaptureInputRef.current?.click()}
                    className="px-4 py-2.5 rounded-xl bg-white border border-[#E8DCC8] hover:border-[#4E7A58] text-xs font-semibold text-[#3B2F2F] transition-all cursor-pointer"
                  >
                    Choose 1–5 Photos
                  </button>
                </div>
              </div>
            ) : null}

            {/* Captured / Selected Photos Grid */}
            {photoItems.length > 0 && (
              <div className="w-full space-y-3 pt-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-[#4E7A58]">
                    {photoItems.length} of {MAX_PHOTOS} photos ready for AI generation
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPhotoItems([]);
                      setCameraError('');
                    }}
                    className="text-[#9E4C4C] hover:underline font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Clear all
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                  {photoItems.map((item, idx) => (
                    <div
                      key={item.id}
                      className="relative rounded-xl overflow-hidden border-2 border-[#4E7A58]/40 bg-white shadow-2xs group aspect-[3/4]"
                    >
                      <img
                        src={item.dataUrl}
                        alt={`Study page ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      <span className="absolute bottom-1.5 left-1.5 px-2 py-0.5 rounded-md bg-[#3B2F2F]/80 text-white text-[10px] font-semibold">
                        Page {idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removePhotoItem(item.id)}
                        title="Remove photo"
                        className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-[#3B2F2F]/80 hover:bg-[#9E4C4C] text-white flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}

                  {photoItems.length < MAX_PHOTOS && !isCameraActive && (
                    <button
                      type="button"
                      onClick={() => cameraCaptureInputRef.current?.click()}
                      className="rounded-xl border-2 border-dashed border-[#4E7A58]/40 hover:border-[#4E7A58] bg-white/70 hover:bg-[#EBF3ED]/40 flex flex-col items-center justify-center gap-1.5 p-3 text-center aspect-[3/4] transition-all cursor-pointer"
                    >
                      <Plus className="w-5 h-5 text-[#4E7A58]" />
                      <span className="text-[11px] font-semibold text-[#4E7A58]">
                        Add Photo
                      </span>
                    </button>
                  )}
                </div>

                {!isCameraActive && photoItems.length < MAX_PHOTOS && (
                  <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={startCamera}
                      className="px-4 py-2 rounded-xl bg-[#4E7A58] hover:bg-[#3F6648] text-white text-xs font-semibold transition-all flex items-center gap-1.5 cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      Capture Another ({photoItems.length}/{MAX_PHOTOS})
                    </button>
                    <button
                      type="button"
                      onClick={() => cameraCaptureInputRef.current?.click()}
                      className="px-4 py-2 rounded-xl bg-white border border-[#E8DCC8] hover:border-[#4E7A58] text-xs font-semibold text-[#3B2F2F] transition-all cursor-pointer"
                    >
                      Add from Gallery
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        ) : (
          <div>
            <textarea
              rows={8}
              value={pastedText}
              onChange={(e) => setPastedText(e.target.value)}
              placeholder="Paste your study notes, textbook excerpt, syllabus topics, or article text here..."
              className="w-full p-4 rounded-xl bg-[#FAF6EF]/40 border border-[#E8DCC8] text-[#3B2F2F] placeholder-[#7A6A5A]/60 text-sm focus:outline-none focus:ring-2 focus:ring-[#6D5D7A]/30 focus:border-[#6D5D7A] leading-relaxed"
            />
            <p className="text-xs text-[#7A6A5A] mt-1.5">{pastedText.length} characters entered.</p>
          </div>
        )}

        {/* Pre-generation Settings Section */}
        <div className="pt-5 border-t border-[#E8DCC8]/60 space-y-6">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-[#FEF3C7] text-[#D97706] flex items-center justify-center">
              <Settings2 className="w-4 h-4" />
            </div>
            <h3 className="font-serif-heading font-bold text-base text-[#3B2F2F]">
              What would you like to generate?
            </h3>
          </div>

          {/* Generation Mode Selector */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {[
              {
                id: 'mcqs' as GenerationMode,
                label: 'MCQs Only',
                sub: 'Exam quiz & detailed review',
                active: 'bg-gradient-to-br from-[#D97706] to-[#B08D57] text-white border-[#D97706]',
              },
              {
                id: 'flashcards' as GenerationMode,
                label: 'Flashcards Only',
                sub: 'Active recall study deck',
                active: 'bg-gradient-to-br from-[#4E7A58] to-[#3B6345] text-white border-[#4E7A58]',
              },
              {
                id: 'both' as GenerationMode,
                label: 'Both MCQs & Cards',
                sub: 'Complete practice pack',
                active: 'bg-gradient-to-br from-[#6D5D7A] to-[#52455D] text-white border-[#6D5D7A]',
              },
            ].map((mode) => (
              <button
                key={mode.id}
                type="button"
                onClick={() => setGenerationMode(mode.id)}
                className={`p-3.5 rounded-2xl border text-left transition-all cursor-pointer ${
                  generationMode === mode.id
                    ? `${mode.active} shadow-xs`
                    : 'bg-[#FAF6EF]/60 text-[#3B2F2F] border-[#E8DCC8] hover:bg-white'
                }`}
              >
                <span className="text-xs font-bold block">{mode.label}</span>
                <span
                  className={`text-[11px] block mt-0.5 ${
                    generationMode === mode.id ? 'text-white/85' : 'text-[#7A6A5A]'
                  }`}
                >
                  {mode.sub}
                </span>
              </button>
            ))}
          </div>

          {/* MCQ Specific Options */}
          {(generationMode === 'mcqs' || generationMode === 'both') && (
            <>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div>
                  <label className="block text-xs font-semibold text-[#3B2F2F] mb-2">
                    Number of MCQs
                  </label>
                  <div className="grid grid-cols-4 gap-2">
                    {[5, 10, 15, 20].map((num) => (
                      <button
                        key={num}
                        type="button"
                        onClick={() => setNumQuestions(num)}
                        className={`py-2.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                          numQuestions === num
                            ? 'bg-[#B08D57] text-white border-[#B08D57] shadow-xs'
                            : 'bg-[#FAF6EF]/60 text-[#3B2F2F] border-[#E8DCC8] hover:bg-white'
                        }`}
                      >
                        {num} Qs
                      </button>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#3B2F2F] mb-2">
                    Exam Style
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {examStyleOptions.map((opt) => {
                      const Icon = opt.icon;
                      const isSelected = examStyle === opt.id;
                      return (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => setExamStyle(opt.id)}
                          className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                            isSelected
                              ? 'bg-white border-[#B08D57] ring-1 ring-[#B08D57]/40 shadow-2xs'
                              : 'bg-[#FAF6EF]/50 border-[#E8DCC8] hover:bg-white'
                          }`}
                        >
                          <div className="flex items-center justify-between mb-1">
                            <span className={`w-6 h-6 rounded-lg flex items-center justify-center ${opt.accent}`}>
                              <Icon className="w-3.5 h-3.5" />
                            </span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-[#B08D57]" />}
                          </div>
                          <span className="text-[11px] font-bold text-[#3B2F2F] block leading-tight">
                            {opt.label}
                          </span>
                          <span className="text-[10px] text-[#7A6A5A] block truncate">
                            {opt.sub}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-semibold text-[#3B2F2F] flex items-center gap-1.5">
                    <Flame className="w-3.5 h-3.5 text-[#D97706]" />
                    Difficulty Level
                  </label>
                  <span className="text-[11px] text-[#7A6A5A]">
                    Scoring 70%+ unlocks the next mastery tier
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-5 gap-2.5">
                  {difficultyOptions.map((lvl) => {
                    const isSelected = level === lvl.id;
                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => setLevel(lvl.id)}
                        className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                          isSelected
                            ? `${lvl.activeClass} shadow-2xs`
                            : 'bg-[#FAF6EF]/50 border-[#E8DCC8] hover:bg-white'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1 mb-1.5">
                          <span className="text-xs font-bold text-[#3B2F2F]">{lvl.label}</span>
                          <span
                            className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                              isSelected ? lvl.badgeClass : 'bg-white text-[#7A6A5A] border border-[#E8DCC8]'
                            }`}
                          >
                            {lvl.sub}
                          </span>
                        </div>
                        <p className="text-[11px] text-[#7A6A5A] line-clamp-2 leading-tight">
                          {lvl.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}

          {/* Flashcards Count & Topic Focus */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-end">
            {(generationMode === 'flashcards' || generationMode === 'both') && (
              <div>
                <label className="block text-xs font-semibold text-[#3B2F2F] mb-2 flex items-center gap-1.5">
                  <Layers className="w-3.5 h-3.5 text-[#4E7A58]" />
                  Number of Flashcards
                </label>
                <div className="grid grid-cols-4 gap-2">
                  {[5, 10, 15, 20].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setNumFlashcards(num)}
                      className={`py-2.5 text-xs font-semibold rounded-xl border transition-all cursor-pointer ${
                        numFlashcards === num
                          ? 'bg-[#4E7A58] text-white border-[#4E7A58] shadow-xs'
                          : 'bg-[#FAF6EF]/60 text-[#3B2F2F] border-[#E8DCC8] hover:bg-white'
                      }`}
                    >
                      {num} Cards
                    </button>
                  ))}
                </div>
              </div>
            )}

            <div className={generationMode === 'mcqs' ? 'md:col-span-2' : ''}>
              <label className="block text-xs font-semibold text-[#3B2F2F] mb-1.5">
                Optional Topic Focus
              </label>
              <input
                type="text"
                value={topicFocus}
                onChange={(e) => setTopicFocus(e.target.value)}
                placeholder="e.g. Inhibitors, Constitutional Checks, Synaptic Plasticity"
                className="w-full px-3.5 py-2.5 rounded-xl bg-[#FAF6EF]/60 border border-[#E8DCC8] text-xs text-[#3B2F2F] placeholder-[#7A6A5A]/50 focus:outline-none focus:ring-2 focus:ring-[#B08D57]/40"
              />
            </div>
          </div>
        </div>

        {/* Error notification */}
        {displayedError && (
          <div className="p-3.5 rounded-xl bg-[#F9EEEE] border border-[#9E4C4C]/30 text-xs text-[#9E4C4C] flex items-center justify-between gap-2 font-medium">
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{displayedError}</span>
            </div>
            {activeJob?.status === 'error' && (
              <button
                type="button"
                onClick={onDismissJob}
                className="text-[11px] underline shrink-0 cursor-pointer"
              >
                Dismiss
              </button>
            )}
          </div>
        )}

        {/* Active / Completed Job Display */}
        {activeJob && activeJob.status !== 'error' && (
          <div className="p-4 rounded-2xl bg-gradient-to-r from-[#FEF7E6] to-[#EBF3ED]/60 border border-[#B08D57]/40 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-semibold text-[#3B2F2F]">
              <span className="flex items-center gap-2">
                <Sparkles
                  className={`w-4 h-4 text-[#D97706] ${isJobRunning ? 'animate-spin' : ''}`}
                />
                {activeJob.progressMsg}
              </span>
              <span className="text-[#B45309]">
                {activeJob.status === 'extracting'
                  ? 'Step 1/2 · Safe to switch tabs'
                  : activeJob.status === 'generating'
                  ? 'Step 2/2 · Safe to switch tabs'
                  : 'Complete'}
              </span>
            </div>
            <div className="w-full h-2.5 rounded-full bg-white overflow-hidden border border-[#E8DCC8]">
              <div
                className="h-full bg-gradient-to-r from-[#D97706] via-[#B08D57] to-[#4E7A58] transition-all duration-300 rounded-full"
                style={{ width: `${activeJob.progressPct}%` }}
              />
            </div>

            {activeJob.status === 'completed' && activeJob.material && (
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <span className="text-xs text-[#4E7A58] font-medium">
                  Saved to your library!
                </span>
                <div className="flex items-center gap-2">
                  {activeJob.mcqs && activeJob.mcqs.length > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenGeneratedQuiz(activeJob.mcqs!, activeJob.material!)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#D97706] text-white text-xs font-semibold cursor-pointer"
                    >
                      Start Quiz ({activeJob.mcqs.length} Qs)
                    </button>
                  )}
                  {activeJob.material.flashcardCount > 0 && (
                    <button
                      type="button"
                      onClick={() => onOpenGeneratedFlashcards(activeJob.material!)}
                      className="px-3.5 py-1.5 rounded-lg bg-[#4E7A58] text-white text-xs font-semibold cursor-pointer"
                    >
                      Open Flashcards ({activeJob.material.flashcardCount})
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Generate Button */}
        <div className="pt-2 flex items-center justify-end">
          <button
            type="button"
            onClick={handleSubmit}
            disabled={isJobRunning}
            className="w-full sm:w-auto px-8 py-3.5 rounded-xl bg-gradient-to-r from-[#B08D57] via-[#C17D3C] to-[#D97706] hover:opacity-95 disabled:opacity-50 text-white font-semibold text-sm shadow-sm transition-all flex items-center justify-center gap-2.5 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {isJobRunning
              ? 'Generating in background...'
              : generationMode === 'flashcards'
              ? `Generate ${numFlashcards} Flashcards`
              : generationMode === 'both'
              ? `Generate ${numQuestions} MCQs + ${numFlashcards} Flashcards`
              : `Generate ${numQuestions} ${level} MCQs`}
          </button>
        </div>
      </div>
    </div>
  );
};
