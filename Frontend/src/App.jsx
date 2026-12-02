
import { useState } from "react";
import { jsPDF } from "jspdf";
import "./App.css";

function App() {
  const [file, setFile] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadResult, setUploadResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");

  // Chat states
  const [chatMessages, setChatMessages] = useState([]);
  const [chatQuestion, setChatQuestion] = useState("");
  const [chatLoading, setChatLoading] = useState(false);

  const supportedTypes = [
    ".pdf", ".docx", ".xlsx", ".txt",
    ".jpg", ".jpeg", ".png"
  ];

  // Handle selected document
  const handleFile = (selectedFile) => {
    if (!selectedFile) return;

    const extension =
      "." + selectedFile.name.split(".").pop().toLowerCase();

    if (!supportedTypes.includes(extension)) {
      alert("Please upload a supported file format.");
      return;
    }

    setFile(selectedFile);
    setUploadResult(null);
    setErrorMessage("");
    setChatMessages([]);
    setChatQuestion("");
  };

  // Upload and analyze document
  const handleAnalyze = async () => {
    if (!file) {
      alert("Please select a document first.");
      return;
    }

    setUploading(true);
    setUploadResult(null);
    setErrorMessage("");
    setChatMessages([]);
    setChatQuestion("");

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/upload",
        {
          method: "POST",
          body: formData,
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.detail || "Upload failed.");
      }

      setUploadResult(result);

    } catch (error) {
      setErrorMessage(error.message);
    } finally {
      setUploading(false);
    }
  };

  // Ask questions about uploaded document
  const handleSendMessage = async (e) => {
    e.preventDefault();

    const question = chatQuestion.trim();
    const documentText = uploadResult?.extracted_text;

    if (!question || !documentText || chatLoading) {
      return;
    }

    // Display user's question
    setChatMessages((previous) => [
      ...previous,
      {
        role: "user",
        content: question
      }
    ]);

    setChatQuestion("");
    setChatLoading(true);

    try {
      const response = await fetch(
        "http://127.0.0.1:8000/chat",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            document_text: documentText,
            question: question
          })
        }
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.detail || "Unable to get an answer."
        );
      }

      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: result.answer || "No answer was returned."
        }
      ]);

    } catch (error) {
      setChatMessages((previous) => [
        ...previous,
        {
          role: "assistant",
          content: `Sorry, something went wrong: ${error.message}`
        }
      ]);
    } finally {
      setChatLoading(false);
    }
  };

  // Display AI information in a readable format
  const renderInformation = (information) => {
    if (
      information === null ||
      information === undefined ||
      information === ""
    ) {
      return <span>Not found</span>;
    }

    if (Array.isArray(information)) {
      return (
        <ul className="information-array">
          {information.map((item, index) => (
            <li key={index}>
              {renderInformation(item)}
            </li>
          ))}
        </ul>
      );
    }

    if (typeof information === "object") {
      return (
        <div className="information-list">
          {Object.entries(information).map(([key, value]) => (
            <div className="information-item" key={key}>
              <strong>
                {key.replace(/_/g, " ")}:
              </strong>
              <div>{renderInformation(value)}</div>
            </div>
          ))}
        </div>
      );
    }

    return String(information);
  };

  // Convert nested AI information into readable PDF text
  const convertToText = (data, level = 0) => {
    if (data === null || data === undefined || data === "") {
      return "Not found";
    }

    if (Array.isArray(data)) {
      return data
        .map((item) => convertToText(item, level))
        .join("\n");
    }

    if (typeof data === "object") {
      return Object.entries(data)
        .map(([key, value]) => {
          const formattedKey = key.replace(/_/g, " ");
          const formattedValue = convertToText(value, level + 1);

          return `${"  ".repeat(level)}${formattedKey}: ${formattedValue}`;
        })
        .join("\n");
    }

    return String(data);
  };

  // Generate and download the PDF report
  const handleDownloadReport = () => {
    if (!uploadResult || !uploadResult.ai_analysis) {
      alert("Please analyze a document first.");
      return;
    }

    const pdf = new jsPDF();

    const pageWidth = pdf.internal.pageSize.getWidth();
    const pageHeight = pdf.internal.pageSize.getHeight();
    const margin = 18;
    const contentWidth = pageWidth - margin * 2;

    let y = 20;

    const checkPageSpace = (requiredSpace = 10) => {
      if (y + requiredSpace > pageHeight - 18) {
        pdf.addPage();
        y = 20;
      }
    };

    const addHeading = (heading) => {
      checkPageSpace(18);

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(14);
      pdf.setTextColor(41, 73, 173);

      pdf.text(heading, margin, y);
      y += 9;

      pdf.setDrawColor(220, 228, 245);
      pdf.line(margin, y, pageWidth - margin, y);

      y += 8;
    };

    const addText = (content, options = {}) => {
      const {
        bold = false,
        fontSize = 10,
        indent = 0
      } = options;

      pdf.setFont("helvetica", bold ? "bold" : "normal");
      pdf.setFontSize(fontSize);
      pdf.setTextColor(51, 65, 85);

      const lines = pdf.splitTextToSize(
        String(content),
        contentWidth - indent
      );

      lines.forEach((line) => {
        checkPageSpace(7);
        pdf.text(line, margin + indent, y);
        y += 5.5;
      });

      y += 2;
    };

    const analysis = uploadResult.ai_analysis;

    // Report title
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(23);
    pdf.setTextColor(41, 73, 173);
    pdf.text("DocuAnalyzer", margin, y);

    y += 10;

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.setTextColor(100, 116, 139);
    pdf.text("AI Document Analysis Report", margin, y);

    y += 12;

    // Document details
    addHeading("Document Details");

    addText(`File Name: ${uploadResult.filename}`, {
      bold: true
    });

    addText(`Document Type: ${analysis.document_type || "Not identified"}`);

    addText(`File Size: ${uploadResult.file_size} bytes`);

    addText(`Characters Extracted: ${uploadResult.character_count}`);

    addText(`Report Generated: ${new Date().toLocaleString()}`);

    // Summary
    addHeading("Document Summary");

    addText(
      analysis.summary || "No summary available."
    );

    // Key points
    addHeading("Key Points");

    const keyPoints = analysis.key_points;

    if (Array.isArray(keyPoints)) {
      keyPoints.forEach((point) => {
        addText(`- ${convertToText(point)}`, {
          indent: 4
        });
      });
    } else {
      addText(convertToText(keyPoints));
    }

    // Extracted information
    addHeading("Extracted Information");

    addText(
      convertToText(analysis.extracted_information)
    );

    // Original extracted text
    addHeading("Original Extracted Text");

    addText(
      uploadResult.extracted_text || "No extracted text available.",
      { fontSize: 9 }
    );

    // Footer on every page
    const totalPages = pdf.internal.getNumberOfPages();

    for (let page = 1; page <= totalPages; page++) {
      pdf.setPage(page);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(130, 140, 155);

      pdf.text(
        `DocuAnalyzer | Page ${page} of ${totalPages}`,
        pageWidth / 2,
        pageHeight - 9,
        { align: "center" }
      );
    }

    const safeFilename = uploadResult.filename
      .replace(/\.[^/.]+$/, "")
      .replace(/[^a-z0-9-_]/gi, "_");

    pdf.save(`${safeFilename}_Analysis_Report.pdf`);
  };

  const aiAnalysis = uploadResult?.ai_analysis;

  return (
    <div className="app">

      {/* Navigation */}
      <nav className="navbar">
        <div className="brand">
          <div className="brand-icon">▤</div>
          <span>DocuAnalyzer</span>
        </div>

        <div className="nav-links">
          <a href="#home">Home</a>
          <a href="#features">Features</a>
          <a href="#upload">Analyze Document</a>
        </div>

        <div className="free-label">Free to use</div>
      </nav>

      {/* Hero Section */}
      <main id="home">
        <section className="hero">

          <div className="hero-badge">
            ✦ AI-Powered Document Intelligence
          </div>

          <h1>
            Your Documents.
            <span> Understood.</span>
          </h1>

          <p className="hero-description">
            Turn complex documents into clear insights.
            Upload any document and let AI extract information,
            generate summaries and answer your questions.
          </p>

          {/* Upload Section */}
          <div
            id="upload"
            className={`upload-card ${dragging ? "dragging" : ""}`}
            onDragOver={(e) => {
              e.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragging(false);
              handleFile(e.dataTransfer.files[0]);
            }}
          >
            <div className="upload-icon">↑</div>

            <h2>Upload Your Document</h2>

            <p>
              Drag and drop your file here or browse files
            </p>

            <label className="browse-button">
              Browse Files

              <input
                type="file"
                accept=".pdf,.docx,.xlsx,.txt,.jpg,.jpeg,.png"
                hidden
                onChange={(e) =>
                  handleFile(e.target.files[0])
                }
              />
            </label>

            {file && (
              <div className="selected-file">
                <span>📄 {file.name}</span>

                <button
                  onClick={() => {
                    setFile(null);
                    setUploadResult(null);
                    setErrorMessage("");
                    setChatMessages([]);
                    setChatQuestion("");
                  }}
                >
                  Remove
                </button>
              </div>
            )}

            <div className="file-formats">
              Supported: PDF, DOCX, XLSX, TXT, JPG, PNG
            </div>
          </div>

          {/* Analyze Button */}
          <button
            className="analyze-button"
            disabled={!file || uploading}
            onClick={handleAnalyze}
          >
            {uploading
              ? "AI is analyzing your document..."
              : "Analyze Document →"}
          </button>

          {/* Error Message */}
          {errorMessage && (
            <div className="upload-error">
              ⚠ {errorMessage}
            </div>
          )}

          {/* Analysis Results */}
          {uploadResult && (
            <section className="results-section">

              <div className="upload-result">
                <h3>✓ Document analyzed successfully!</h3>

                <p>
                  <strong>File:</strong>{" "}
                  {uploadResult.filename}
                </p>

                <p>
                  <strong>File size:</strong>{" "}
                  {uploadResult.file_size} bytes
                </p>

                <p>
                  <strong>Characters extracted:</strong>{" "}
                  {uploadResult.character_count}
                </p>
              </div>

              {/* AI Results */}
              {aiAnalysis && (
                <div className="ai-analysis-card">

                  <div className="ai-heading">
                    <span>✦</span>
                    <h2>AI Document Analysis</h2>
                  </div>

                  <div className="analysis-item">
                    <h3>📁 Document Type</h3>
                    <p>
                      {renderInformation(aiAnalysis.document_type)}
                    </p>
                  </div>

                  <div className="analysis-item">
                    <h3>📝 Document Summary</h3>
                    <p>
                      {renderInformation(aiAnalysis.summary)}
                    </p>
                  </div>

                  <div className="analysis-item">
                    <h3>🔑 Key Points</h3>
                    {renderInformation(aiAnalysis.key_points)}
                  </div>

                  <div className="analysis-item">
                    <h3>📌 Extracted Information</h3>
                    {renderInformation(
                      aiAnalysis.extracted_information
                    )}
                  </div>

                  <p className="ai-disclaimer">
                    AI-generated results may contain errors.
                    Please verify important information
                    with the original document.
                  </p>

                </div>
              )}

              {/* Download PDF Button */}
              <button
                className="analyze-button download-button"
                onClick={handleDownloadReport}
              >
                ↓ Download Analysis Report (PDF)
              </button>

              {/* Chat With Document */}
              <div className="chat-card">

                <div className="chat-heading">
                  <span>💬</span>
                  <div>
                    <h2>Chat With Your Document</h2>
                    <p>
                      Ask questions and get answers from your uploaded document.
                    </p>
                  </div>
                </div>

                <div className="chat-messages">

                  {chatMessages.length === 0 && (
                    <div className="chat-welcome">
                      <span>✦</span>
                      <p>
                        Hello! I've analyzed your document.
                        What would you like to know?
                      </p>
                      <small>
                        Example: What is the main topic of this document?
                      </small>
                    </div>
                  )}

                  {chatMessages.map((message, index) => (
                    <div
                      key={index}
                      className={`chat-message ${message.role}`}
                    >
                      <div className="chat-avatar">
                        {message.role === "user" ? "You" : "AI"}
                      </div>

                      <div className="chat-bubble">
                        {message.content}
                      </div>
                    </div>
                  ))}

                  {chatLoading && (
                    <div className="chat-message assistant">
                      <div className="chat-avatar">AI</div>
                      <div className="chat-bubble typing">
                        AI is thinking...
                      </div>
                    </div>
                  )}

                </div>

                <form
                  className="chat-input-area"
                  onSubmit={handleSendMessage}
                >
                  <input
                    type="text"
                    value={chatQuestion}
                    onChange={(e) => setChatQuestion(e.target.value)}
                    placeholder="Ask anything about your document..."
                    disabled={chatLoading}
                  />

                  <button
                    type="submit"
                    disabled={!chatQuestion.trim() || chatLoading}
                  >
                    {chatLoading ? "Thinking..." : "Send ➤"}
                  </button>
                </form>

                <p className="chat-disclaimer">
                  AI-generated answers may contain errors.
                  Verify important details with your original document.
                </p>

              </div>

              {/* Original Extracted Text */}
              <div className="extracted-text-card">
                <h2>📄 Original Extracted Text</h2>

                <p>
                  Text identified from your uploaded document.
                </p>

                <pre
                  style={{
                    whiteSpace: "pre-wrap",
                    overflowWrap: "anywhere",
                    textAlign: "left",
                    background: "#f7f9fc",
                    padding: "20px",
                    borderRadius: "10px",
                    maxHeight: "500px",
                    overflowY: "auto",
                    lineHeight: "1.7",
                    fontSize: "14px",
                    color: "#334155"
                  }}
                >
                  {uploadResult.extracted_text}
                </pre>
              </div>

            </section>
          )}

          <p className="privacy-note">
            Uploaded documents are processed by the application
            for analysis. Avoid uploading sensitive information
            during testing.
          </p>

        </section>

        {/* Features */}
        <section id="features" className="features-section">

          <h2>
            Everything you need to understand documents
          </h2>

          <p className="features-description">
            One simple platform for smarter document analysis.
          </p>

          <div className="feature-grid">

            <div className="feature-card">
              <div className="feature-icon">📄</div>
              <h3>Smart Summarization</h3>
              <p>
                Convert lengthy documents into
                easy-to-understand summaries.
              </p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">🔍</div>
              <h3>Information Extraction</h3>
              <p>
                Discover important details and
                relevant information automatically.
              </p>
            </div>

            <div className="feature-card">
              <div className="feature-icon">💬</div>
              <h3>Ask Your Documents</h3>
              <p>
                Ask questions and get answers
                based on your uploaded documents.
              </p>
            </div>

          </div>
        </section>
      </main>

      {/* Footer */}
      <footer>
        <div className="brand">
          <div className="brand-icon">▤</div>
          <span>DocuAnalyzer</span>
        </div>

        <p>Understand more. Work smarter.</p>
        <p>© 2026 DocuAnalyzer. All rights reserved.</p>
      </footer>

    </div>
  );
}

export default App;
