;;; Taiwan Garden Project Development Manifest
;;; Complete development environment for cross-platform Mandarin learning system

(use-modules (gnu packages)
             (gnu packages virtualization)
             (gnu packages networking)
             (gnu packages disk)
             (gnu packages linux)
             (gnu packages admin)
             (gnu packages web)
             (gnu packages node)
             (gnu packages rust)
             (gnu packages python)
             (gnu packages emacs)
             (gnu packages audio)
             (gnu packages video)
             (gnu packages image)
             (gnu packages fonts)
             (gnu packages fontutils)
             (gnu packages pkg-config)
             (gnu packages build-tools)
             (gnu packages version-control)
             (gnu packages compression))

;; Add path for custom packages
(add-to-load-path (string-append (getenv "HOME") "/.config/guix/packages"))

;; Core development packages
(define core-dev-packages
  (specifications->packages
    '("git" "git-lfs" "gh"
      "node" "npm" "typescript"
      "rust" "rust-cargo" "rust-analyzer"
      "python" "python-pip"
      "emacs" "emacs-rust-mode" "emacs-typescript-mode"
      "pkg-config" "gcc-toolchain")))

;; Virtualization and testing packages
(define virtualization-packages
  (specifications->packages
    '(;; Core virtualization
      "qemu" "libvirt" "virt-manager" "virt-viewer" 
      "ovmf" "seabios" "swtpm"
      
      ;; Network and storage
      "bridge-utils" "iptables" "dnsmasq"
      "parted" "gdisk" "dosfstools" "ntfs-3g"
      "hfsutils" "hfsprogs" "exfat-utils"
      
      ;; Development tools
      "guestfs-tools" "libguestfs" "qemu-utils"
      "socat" "netcat" "tcpdump" "nmap"
      
      ;; Container support
      "podman" "buildah" "skopeo" "crun"
      "slirp4netns" "fuse-overlayfs"
      
      ;; Testing utilities
      "stress" "memtester" "htop" "iotop"
      "vnc4server" "tigervnc-client")))

;; Web development and testing
(define web-packages
  (specifications->packages
    '("chromium" "firefox" "webkit2gtk"
      "nodejs" "npm" "yarn"
      "nginx" "apache-httpd"
      "curl" "wget" "jq")))

;; Audio/Video for Mandarin learning features
(define multimedia-packages
  (specifications->packages
    '("ffmpeg" "sox" "pulseaudio" "pipewire"
      "gstreamer" "gst-plugins-base" "gst-plugins-good"
      "webrtc-audio-processing" "speex" "speexdsp"
      "opus" "flac" "vorbis-tools")))

;; Fonts for Mandarin display
(define font-packages
  (specifications->packages
    '("font-google-noto" "font-google-noto-serif-cjk"
      "font-google-noto-sans-cjk" "font-awesome"
      "fontconfig" "freetype")))

;; Graphics and 3D for visualization features
(define graphics-packages
  (specifications->packages
    '("mesa" "mesa-utils" "glew" "freeglut"
      "vulkan-loader" "vulkan-tools"
      "imagemagick" "gimp" "blender")))

;; Compression and archive tools
(define archive-packages
  (specifications->packages
    '("p7zip" "unzip" "unrar" "tar" "gzip" "xz"
      "zstd" "lz4" "bzip2")))

;; All packages combined
(packages->manifest
  (append
    core-dev-packages
    virtualization-packages
    web-packages
    multimedia-packages
    font-packages
    graphics-packages
    archive-packages))