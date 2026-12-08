import React, { useState, useCallback, useEffect } from 'react';
import { Upload, Image, X, Camera, AlertCircle, CheckCircle, Loader2, FolderOpen, Clock, ArrowLeft, Building, Home, User, MapPin } from 'lucide-react';
import axios from 'axios';

const API_BASE_URL = process.env.REACT_APP_API_URL || 'https://bdzcy4vy56.execute-api.us-east-1.amazonaws.com/prod';

function LeaseComparison({ 
  onComparisonComplete, 
  isComparing, 
  setIsComparing, 
  uploadedImages, 
  setUploadedImages,
  selectedProperty,
  onBack
}) {
  const [dragActive, setDragActive] = useState({ before: false, after: false });
  const [error, setError] = useState(null);
  const [uploadProgress, setUploadProgress] = useState({ before: 0, after: 0 });
  const [showPreviousImages, setShowPreviousImages] = useState(false);
  const [previousImages, setPreviousImages] = useState([]);
  const [loadingPrevious, setLoadingPrevious] = useState(false);

  // Fetch previously uploaded before images for this specific property
  const fetchPreviousImages = async () => {
    if (!selectedProperty) return;
    
    setLoadingPrevious(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        owner: selectedProperty.owner,
        floor: selectedProperty.floor,
        room: selectedProperty.room
      });
      const { data } = await axios.get(`${API_BASE_URL}/list-before-images?${params}`);
      setPreviousImages(data.images || []);
      setShowPreviousImages(true);
    } catch (err) {
      console.error('Error fetching previous images:', err);
      setError('Failed to load previous images');
    } finally {
      setLoadingPrevious(false);
    }
  };

  // Auto-fetch previous images when component mounts
  useEffect(() => {
    if (selectedProperty) {
      // Auto-load previous images in background
      const loadPrevious = async () => {
        try {
          const params = new URLSearchParams({
            owner: selectedProperty.owner,
            floor: selectedProperty.floor,
            room: selectedProperty.room
          });
          const { data } = await axios.get(`${API_BASE_URL}/list-before-images?${params}`);
          setPreviousImages(data.images || []);
        } catch (err) {
          console.error('Error pre-loading previous images:', err);
        }
      };
      loadPrevious();
    }
  }, [selectedProperty]);

  // Select a previous image as "before"
  const selectPreviousImage = (image) => {
    setUploadedImages(prev => ({
      ...prev,
      before: {
        file: null,
        preview: image.downloadUrl,
        name: image.filename,
        key: image.key,
        isFromS3: true
      }
    }));
    setShowPreviousImages(false);
  };

  // Handle drag events
  const handleDrag = useCallback((e, type, active) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(prev => ({ ...prev, [type]: active }));
  }, []);

  // Handle file drop
  const handleDrop = useCallback((e, type) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(prev => ({ ...prev, [type]: false }));
    
    const files = e.dataTransfer?.files || e.target?.files;
    if (files && files[0]) {
      handleFileSelect(files[0], type);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedProperty]);

  // Remove uploaded image
  const removeImage = useCallback((type) => {
    setUploadedImages(prev => ({ ...prev, [type]: null }));
    setUploadProgress(prev => ({ ...prev, [type]: 0 }));
  }, [setUploadedImages]);

  // Upload image to S3 with property details
  const uploadToS3 = async (imageData, type) => {
    try {
      const { data: presignedData } = await axios.post(`${API_BASE_URL}/upload-url`, {
        filename: imageData.name,
        contentType: imageData.file.type,
        imageType: type,
        owner: selectedProperty?.owner || 'default',
        floor: selectedProperty?.floor || 'floor1',
        room: selectedProperty?.room || 'room1'
      });

      await axios.put(presignedData.uploadUrl, imageData.file, {
        headers: {
          'Content-Type': imageData.file.type
        },
        onUploadProgress: (progressEvent) => {
          const progress = Math.round((progressEvent.loaded * 100) / progressEvent.total);
          setUploadProgress(prev => ({ ...prev, [type]: progress }));
        }
      });

      return { key: presignedData.key, downloadUrl: presignedData.downloadUrl };
    } catch (err) {
      throw new Error(`Failed to upload ${type} image`);
    }
  };

  // Handle file selection - upload "before" images immediately to S3
  const handleFileSelect = useCallback(async (file, type) => {
    setError(null);
    
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/heic'];
    if (!validTypes.includes(file.type)) {
      setError('Please upload a valid image file (JPEG, PNG, WebP, or HEIC)');
      return;
    }
    
    if (file.size > 10 * 1024 * 1024) {
      setError('File size must be less than 10MB');
      return;
    }
    
    const reader = new FileReader();
    reader.onload = async (e) => {
      const preview = e.target.result;
      
      // For "before" images, upload to S3 immediately so they're saved permanently
      if (type === 'before') {
        setUploadedImages(prev => ({
          ...prev,
          [type]: {
            file,
            preview,
            name: file.name,
            uploading: true
          }
        }));
        
        try {
          const imageData = { name: file.name, file };
          const { key, downloadUrl } = await uploadToS3(imageData, 'before');
          
          setUploadedImages(prev => ({
            ...prev,
            before: {
              file: null,
              preview: downloadUrl || preview,
              name: file.name,
              key: key,
              isFromS3: true,
              uploading: false
            }
          }));
        } catch (err) {
          setError('Failed to save before image. Please try again.');
          setUploadedImages(prev => ({ ...prev, before: null }));
        }
      } else {
        // For "after" images, just store locally until compare
        setUploadedImages(prev => ({
          ...prev,
          [type]: {
            file,
            preview,
            name: file.name
          }
        }));
      }
    };
    reader.readAsDataURL(file);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setUploadedImages, selectedProperty]);

  // Handle comparison
  const handleCompare = async () => {
    if (!uploadedImages.before || !uploadedImages.after) {
      setError('Please upload both before and after images');
      return;
    }

    if (uploadedImages.before.uploading) {
      setError('Please wait for the before image to finish uploading');
      return;
    }

    setIsComparing(true);
    setError(null);

    try {
      let beforeKey = uploadedImages.before.key;
      let afterKey;

      // Upload after image
      if (uploadedImages.after.isFromS3) {
        afterKey = uploadedImages.after.key;
      } else {
        const result = await uploadToS3(uploadedImages.after, 'after');
        afterKey = result.key;
      }

      // Request comparison analysis
      const { data: comparisonResult } = await axios.post(`${API_BASE_URL}/compare`, {
        beforeImageKey: beforeKey,
        afterImageKey: afterKey
      });

      onComparisonComplete(comparisonResult);
    } catch (err) {
      console.error('Comparison error:', err);
      setError(err.response?.data?.message || err.message || 'Failed to compare images. Please try again.');
      setIsComparing(false);
    }
  };

  // Image upload zone component
  const ImageUploadZone = ({ type, label, icon: Icon }) => {
    const image = uploadedImages[type];
    const isActive = dragActive[type];
    const progress = uploadProgress[type];

    return (
      <div className="flex-1">
        <label className="block text-sm font-medium text-dark-300 mb-2">
          {label}
        </label>
        
        {!image ? (
          <div
            className={`
              relative border-2 border-dashed rounded-xl p-6 text-center cursor-pointer
              transition-all duration-200 ease-in-out min-h-[200px] flex flex-col items-center justify-center
              ${isActive 
                ? 'border-primary-500 bg-primary-500/10' 
                : 'border-dark-600 hover:border-primary-400 hover:bg-dark-800/60'
              }
            `}
            onDragEnter={(e) => handleDrag(e, type, true)}
            onDragLeave={(e) => handleDrag(e, type, false)}
            onDragOver={(e) => handleDrag(e, type, true)}
            onDrop={(e) => handleDrop(e, type)}
            onClick={() => document.getElementById(`file-${type}`).click()}
          >
            <input
              id={`file-${type}`}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/heic"
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.[0]) {
                  handleFileSelect(e.target.files[0], type);
                }
              }}
            />
            
            <div className={`
              w-14 h-14 rounded-full flex items-center justify-center mb-3
              ${isActive ? 'bg-primary-500/100/20' : 'bg-dark-700/50'}
            `}>
              <Icon className={`h-7 w-7 ${isActive ? 'text-primary-600' : 'text-dark-500'}`} />
            </div>
            
            <p className="text-sm font-medium text-dark-300 mb-1">
              {isActive ? 'Drop image here' : 'Drag & drop or click to upload'}
            </p>
            <p className="text-xs text-dark-400">
              JPEG, PNG, WebP up to 10MB
            </p>
          </div>
        ) : (
          <div className={`relative border-2 rounded-xl overflow-hidden ${image.isFromS3 ? 'border-blue-500/40 bg-blue-500/10' : image.uploading ? 'border-yellow-500/40 bg-yellow-500/10' : 'border-green-300 bg-green-500/10'}`}>
            <div className="aspect-video relative">
              <img
                src={image.preview}
                alt={`${type} preview`}
                className="w-full h-full object-cover"
              />
              
              {/* Uploading overlay */}
              {image.uploading && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <div className="text-white text-center">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                    <span className="text-sm">Saving to cloud...</span>
                  </div>
                </div>
              )}
              
              {/* Progress overlay */}
              {isComparing && progress > 0 && progress < 100 && (
                <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
                  <div className="text-white text-center">
                    <Loader2 className="h-8 w-8 animate-spin mx-auto mb-2" />
                    <span className="text-sm">{progress}%</span>
                  </div>
                </div>
              )}
              
              {/* Status indicator */}
              {!isComparing && !image.uploading && (
                <div className={`absolute top-2 right-2 text-white p-1.5 rounded-full ${image.isFromS3 ? 'bg-blue-500/100' : 'bg-green-500/100'}`}>
                  {image.isFromS3 ? <Clock className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />}
                </div>
              )}
            </div>
            
            {/* Image info bar */}
            <div className={`p-3 bg-dark-800/80 border-t flex items-center justify-between ${image.isFromS3 ? 'border-blue-500/30' : image.uploading ? 'border-yellow-500/30' : 'border-green-500/30'}`}>
              <div className="flex items-center space-x-2 min-w-0">
                <Image className="h-4 w-4 text-dark-500 flex-shrink-0" />
                <span className="text-sm text-dark-400 truncate">{image.name}</span>
                {image.isFromS3 && (
                  <span className="text-xs bg-blue-500/20 text-blue-400 px-2 py-0.5 rounded-full">Saved</span>
                )}
                {image.uploading && (
                  <span className="text-xs bg-yellow-500/20 text-yellow-400 px-2 py-0.5 rounded-full">Uploading...</span>
                )}
              </div>
              
              {!isComparing && !image.uploading && (
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    removeImage(type);
                  }}
                  className="p-1.5 hover:bg-red-100 rounded-full text-dark-500 hover:text-red-500 transition-colors"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="card">
      {/* Header with back button and property info */}
      <div className="p-6 border-b border-dark-700/50">
        <div className="flex items-center justify-between mb-3">
          <button
            onClick={onBack}
            className="flex items-center space-x-2 text-dark-400 hover:text-dark-100 transition-colors"
          >
            <ArrowLeft className="h-5 w-5" />
            <span>Back to Properties</span>
          </button>
        </div>
        
        <h3 className="text-lg font-semibold text-dark-100 flex items-center">
          <Camera className="h-5 w-5 mr-2 text-primary-600" />
          Property Condition Comparison
        </h3>
        
        {/* Selected Property Info */}
        {selectedProperty && (
          <div className="mt-3 p-3 bg-primary-500/10 border border-primary-100 rounded-lg">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
              <div className="flex items-center space-x-1 text-primary-700">
                <User className="h-4 w-4" />
                <span className="font-medium">{selectedProperty.owner}</span>
              </div>
              {selectedProperty.location && (
                <div className="flex items-center space-x-1 text-primary-600">
                  <MapPin className="h-4 w-4" />
                  <span>{selectedProperty.location}</span>
                </div>
              )}
              <div className="flex items-center space-x-1 text-primary-600">
                <Building className="h-4 w-4" />
                <span>{selectedProperty.floor}</span>
              </div>
              <div className="flex items-center space-x-1 text-primary-600">
                <Home className="h-4 w-4" />
                <span>{selectedProperty.room}</span>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="p-6">
        {/* Error Alert */}
        {error && (
          <div className="mb-6 p-4 bg-red-500/10 border border-red-500/30 rounded-lg flex items-start space-x-3 animate-fadeIn">
            <AlertCircle className="h-5 w-5 text-red-500 flex-shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-medium text-red-300">Error</p>
              <p className="text-sm text-red-400">{error}</p>
            </div>
          </div>
        )}

        {/* Previously saved images notification */}
        {previousImages.length > 0 && !uploadedImages.before && (
          <div className="mb-6 p-4 bg-blue-500/10 border border-blue-500/30 rounded-lg">
            <div className="flex items-center justify-between">
              <div className="flex items-center space-x-3">
                <FolderOpen className="h-5 w-5 text-blue-400" />
                <div>
                  <p className="text-sm font-medium text-blue-300">
                    {previousImages.length} saved move-in photo{previousImages.length !== 1 ? 's' : ''} found
                  </p>
                  <p className="text-xs text-blue-400">Click to select a previously uploaded image</p>
                </div>
              </div>
              <button
                onClick={() => setShowPreviousImages(true)}
                className="px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700 transition-colors"
              >
                View Photos
              </button>
            </div>
          </div>
        )}

        {/* Upload Zones */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
          <div>
            <ImageUploadZone
              type="before"
              label="Before (Move-in)"
              icon={Upload}
            />
            {/* Show Previously Uploaded Button */}
            <button
              onClick={fetchPreviousImages}
              disabled={loadingPrevious}
              className="mt-3 w-full flex items-center justify-center space-x-2 py-2 px-4 border border-dark-600 rounded-lg text-sm text-dark-400 hover:bg-dark-800/60 hover:border-primary-400 transition-colors"
            >
              {loadingPrevious ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <FolderOpen className="h-4 w-4" />
              )}
              <span>Show Previously Uploaded</span>
            </button>
          </div>
          <ImageUploadZone
            type="after"
            label="After (Move-out)"
            icon={Upload}
          />
        </div>

        {/* Previous Images Modal */}
        {showPreviousImages && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-dark-800/80 rounded-xl shadow-xl max-w-2xl w-full max-h-[80vh] overflow-hidden">
              <div className="p-4 border-b border-dark-700 flex items-center justify-between">
                <div>
                  <h3 className="font-semibold text-dark-100 flex items-center">
                    <Clock className="h-5 w-5 mr-2 text-primary-600" />
                    Previously Uploaded Move-in Photos
                  </h3>
                  {selectedProperty && (
                    <p className="text-xs text-dark-400 mt-1">
                      {selectedProperty.owner} • {selectedProperty.floor} • {selectedProperty.room}
                    </p>
                  )}
                </div>
                <button
                  onClick={() => setShowPreviousImages(false)}
                  className="p-2 hover:bg-dark-700/50 rounded-full"
                >
                  <X className="h-5 w-5 text-dark-400" />
                </button>
              </div>
              
              <div className="p-4 overflow-y-auto max-h-[60vh]">
                {previousImages.length === 0 ? (
                  <div className="text-center py-8 text-dark-400">
                    <FolderOpen className="h-12 w-12 mx-auto mb-3 text-gray-300" />
                    <p>No previously uploaded images for this room</p>
                    <p className="text-sm mt-1">Upload a move-in photo to get started</p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
                    {previousImages.map((image, index) => (
                      <div
                        key={image.key}
                        onClick={() => selectPreviousImage(image)}
                        className="cursor-pointer group relative border-2 border-dark-700 rounded-lg overflow-hidden hover:border-primary-500 transition-colors"
                      >
                        <img
                          src={image.downloadUrl}
                          alt={`Previous ${index + 1}`}
                          className="w-full h-32 object-cover"
                        />
                        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/30 transition-colors flex items-center justify-center">
                          <span className="text-white opacity-0 group-hover:opacity-100 text-sm font-medium">
                            Select
                          </span>
                        </div>
                        <div className="p-2 bg-dark-800/60">
                          <p className="text-xs text-dark-400 truncate">{image.filename}</p>
                          <p className="text-xs text-dark-500">
                            {new Date(image.lastModified).toLocaleDateString()}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Compare Button */}
        <button
          onClick={handleCompare}
          disabled={!uploadedImages.before || !uploadedImages.after || isComparing || uploadedImages.before?.uploading}
          className={`
            w-full py-3 px-4 rounded-xl font-semibold text-white
            flex items-center justify-center space-x-2
            transition-all duration-200
            ${(!uploadedImages.before || !uploadedImages.after || isComparing || uploadedImages.before?.uploading)
              ? 'bg-gray-300 cursor-not-allowed'
              : 'bg-primary-600 hover:bg-primary-700 shadow-lg hover:shadow-xl'
            }
          `}
        >
          {isComparing ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Analyzing Images...</span>
            </>
          ) : uploadedImages.before?.uploading ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" />
              <span>Saving Before Image...</span>
            </>
          ) : (
            <>
              <CheckCircle className="h-5 w-5" />
              <span>Compare Images</span>
            </>
          )}
        </button>

        {/* Tips */}
        <div className="mt-6 p-4 bg-blue-500/10 border border-blue-100 rounded-lg">
          <p className="text-sm font-medium text-blue-300 mb-2">📸 Tips for best results:</p>
          <ul className="text-xs text-blue-400 space-y-1">
            <li>• Take photos from the same angle and distance</li>
            <li>• Ensure good lighting in both images</li>
            <li>• Capture the full area you want to compare</li>
            <li>• Before photos are saved permanently for this room</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

export default LeaseComparison;
