#!/bin/bash
# macOS KVM Setup for Taiwan Garden Development
# Based on OSX-KVM project for testing iOS/macOS features

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m'

# Configuration
VM_DIR="$HOME/personal/projects/taiwan-garden/vms/macos"
OSK_KEY="ourhardworkbythesewordsguardedpleasedontsteal(c)AppleComputerInc"
MACOS_VERSION="ventura"  # monterey, ventura, or sonoma
RESOLUTION="1920x1080"

echo -e "${BLUE}macOS KVM Setup for Taiwan Garden${NC}"
echo "==================================="
echo -e "${YELLOW}This setup is for development and testing purposes only${NC}"
echo ""

# Check dependencies
check_dependencies() {
    echo -e "${YELLOW}Checking dependencies...${NC}"
    
    local missing_deps=()
    
    for cmd in qemu-system-x86_64 git python3 pip dmg2img; do
        if ! command -v $cmd &> /dev/null; then
            missing_deps+=($cmd)
        fi
    done
    
    if [ ${#missing_deps[@]} -ne 0 ]; then
        echo -e "${RED}Missing dependencies: ${missing_deps[*]}${NC}"
        echo "Install with:"
        echo "  sudo apt install qemu-system-x86 git python3-pip dmg2img"
        exit 1
    fi
    
    echo -e "${GREEN}✓ All dependencies installed${NC}"
}

# Clone OSX-KVM repository
clone_osx_kvm() {
    echo -e "${YELLOW}Setting up OSX-KVM...${NC}"
    
    mkdir -p "$VM_DIR"
    cd "$VM_DIR"
    
    if [[ ! -d "OSX-KVM" ]]; then
        git clone https://github.com/kholia/OSX-KVM.git
        echo -e "${GREEN}✓ OSX-KVM cloned${NC}"
    else
        cd OSX-KVM
        git pull
        cd ..
        echo -e "${GREEN}✓ OSX-KVM updated${NC}"
    fi
}

# Download macOS installer
download_macos() {
    echo -e "${YELLOW}Downloading macOS installer...${NC}"
    
    cd "$VM_DIR/OSX-KVM"
    
    case $MACOS_VERSION in
        monterey)
            ./fetch-macOS-v2.py --version 12
            ;;
        ventura)
            ./fetch-macOS-v2.py --version 13
            ;;
        sonoma)
            ./fetch-macOS-v2.py --version 14
            ;;
        *)
            echo -e "${RED}Unknown macOS version: $MACOS_VERSION${NC}"
            exit 1
            ;;
    esac
    
    # Convert DMG to IMG
    if ls BaseSystem.dmg &> /dev/null; then
        dmg2img -i BaseSystem.dmg BaseSystem.img
        echo -e "${GREEN}✓ macOS installer prepared${NC}"
    fi
}

# Create OpenCore EFI
setup_opencore() {
    echo -e "${YELLOW}Setting up OpenCore...${NC}"
    
    cd "$VM_DIR/OSX-KVM"
    
    # Use the provided OpenCore setup
    if [[ ! -f "OpenCore/OpenCore.qcow2" ]]; then
        ./opencore-image-ng.sh --version latest
    fi
    
    echo -e "${GREEN}✓ OpenCore configured${NC}"
}

# Create VM disk
create_vm_disk() {
    echo -e "${YELLOW}Creating VM disk...${NC}"
    
    cd "$VM_DIR/OSX-KVM"
    
    if [[ ! -f "mac_hdd_ng.img" ]]; then
        qemu-img create -f qcow2 mac_hdd_ng.img 128G
        echo -e "${GREEN}✓ VM disk created (128GB)${NC}"
    else
        echo -e "${GREEN}✓ Using existing VM disk${NC}"
    fi
}

# Generate launch script
create_launch_script() {
    echo -e "${YELLOW}Creating launch script...${NC}"
    
    cat > "$VM_DIR/launch-macos.sh" << EOF
#!/bin/bash
# Launch macOS VM for Taiwan Garden Development

cd "$VM_DIR/OSX-KVM"

# Base variables
ALLOCATED_RAM="8192"
CPU_THREADS="4"
OSK="$OSK_KEY"

# QEMU command
qemu-system-x86_64 \\
    -enable-kvm \\
    -m \$ALLOCATED_RAM \\
    -cpu host,kvm=on,vendor=GenuineIntel,+invtsc,vmware-cpuid-freq=on,+ssse3,+sse4.2,+popcnt,+avx,+aes,+xsave,+xsaveopt,check \\
    -machine q35 \\
    -smp \$CPU_THREADS,cores=2 \\
    -usb -device usb-kbd -device usb-tablet \\
    -device isa-applesmc,osk="\$OSK" \\
    -drive if=pflash,format=raw,readonly=on,file="./OVMF_CODE.fd" \\
    -drive if=pflash,format=raw,file="./OVMF_VARS-1024x768.fd" \\
    -smbios type=2 \\
    -device ich9-intel-hda -device hda-duplex \\
    -device ich9-ahci,id=sata \\
    -drive id=OpenCoreBoot,if=none,snapshot=on,format=qcow2,file="./OpenCore/OpenCore.qcow2" \\
    -device ide-hd,bus=sata.2,drive=OpenCoreBoot \\
    -device ide-hd,bus=sata.3,drive=InstallMedia \\
    -drive id=InstallMedia,if=none,file="./BaseSystem.img",format=raw \\
    -drive id=MacHDD,if=none,file="./mac_hdd_ng.img",format=qcow2 \\
    -device ide-hd,bus=sata.4,drive=MacHDD \\
    -netdev user,id=net0,hostfwd=tcp::2222-:22,hostfwd=tcp::5900-:5900,hostfwd=tcp::3000-:3000,hostfwd=tcp::8080-:8080 \\
    -device virtio-net-pci,netdev=net0,id=net0,mac=52:54:00:c9:18:27 \\
    -monitor stdio \\
    -device VGA,vgamem_mb=128 \\
    -display sdl,gl=on \\
    -device virtio-serial-pci \\
    -device virtserialport,chardev=spicechannel0,name=com.redhat.spice.0 \\
    -chardev spicevmc,id=spicechannel0,name=vdagent
EOF
    
    chmod +x "$VM_DIR/launch-macos.sh"
    echo -e "${GREEN}✓ Launch script created${NC}"
}

# Create passthrough script for GPU acceleration
create_passthrough_script() {
    echo -e "${YELLOW}Creating GPU passthrough script...${NC}"
    
    cat > "$VM_DIR/launch-macos-gpu.sh" << 'EOF'
#!/bin/bash
# macOS VM with GPU Passthrough (requires IOMMU)

echo "GPU Passthrough requires:"
echo "1. IOMMU enabled in BIOS"
echo "2. VFIO drivers configured"
echo "3. Dedicated GPU for passthrough"
echo ""

# Check IOMMU
if ! dmesg | grep -q "IOMMU"; then
    echo "IOMMU not enabled. Enable VT-d (Intel) or AMD-Vi in BIOS"
    exit 1
fi

# Display available GPUs
echo "Available GPUs:"
lspci | grep -E "VGA|3D"
echo ""
echo "Configure VFIO for your GPU before running this script"

# Add to kernel parameters:
# intel_iommu=on iommu=pt vfio-pci.ids=VENDOR:DEVICE

# GPU passthrough would be added to the QEMU command:
# -device vfio-pci,host=01:00.0,multifunction=on \
# -device vfio-pci,host=01:00.1
EOF
    
    chmod +x "$VM_DIR/launch-macos-gpu.sh"
    echo -e "${GREEN}✓ GPU passthrough script created${NC}"
}

# Create iOS development setup script
create_ios_dev_script() {
    echo -e "${YELLOW}Creating iOS development setup script...${NC}"
    
    cat > "$VM_DIR/setup-ios-dev.sh" << 'EOF'
#!/bin/bash
# Setup iOS Development Environment in macOS VM

echo "iOS Development Setup for Taiwan Garden"
echo "========================================"

# This script should be run inside the macOS VM

# Install Xcode Command Line Tools
xcode-select --install

# Install Homebrew
/bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"

# Install development tools
brew install node
brew install watchman
brew install cocoapods
brew install ios-deploy

# Install React Native CLI
npm install -g react-native-cli
npm install -g expo-cli

# Setup Taiwan Garden project
cd ~/Desktop
git clone https://github.com/yourusername/taiwan-garden.git
cd taiwan-garden/mobile/observer-app
npm install
cd ios
pod install

echo "iOS development environment ready!"
echo "Open Xcode and load: ~/Desktop/taiwan-garden/mobile/observer-app/ios"
EOF
    
    chmod +x "$VM_DIR/setup-ios-dev.sh"
    echo -e "${GREEN}✓ iOS development script created${NC}"
}

# Create network bridge for better performance
setup_network_bridge() {
    echo -e "${YELLOW}Creating network bridge configuration...${NC}"
    
    cat > "$VM_DIR/setup-bridge.sh" << 'EOF'
#!/bin/bash
# Setup network bridge for macOS VM

BRIDGE="br-macos"
TAP="tap-macos"

# Run as root
if [[ $EUID -ne 0 ]]; then
   echo "Run with sudo for network setup"
   exit 1
fi

# Create bridge
ip link add name $BRIDGE type bridge
ip addr add 192.168.50.1/24 dev $BRIDGE
ip link set $BRIDGE up

# Create TAP
ip tuntap add $TAP mode tap user $SUDO_USER
ip link set $TAP master $BRIDGE
ip link set $TAP up

# Enable forwarding
echo 1 > /proc/sys/net/ipv4/ip_forward
iptables -t nat -A POSTROUTING -o $(ip route | grep default | awk '{print $5}') -j MASQUERADE

echo "Network bridge configured"
echo "Use in QEMU: -netdev tap,id=net0,ifname=$TAP,script=no,downscript=no"
EOF
    
    chmod +x "$VM_DIR/setup-bridge.sh"
    echo -e "${GREEN}✓ Network bridge script created${NC}"
}

# Main setup flow
main() {
    echo -e "${BLUE}Starting macOS KVM Setup${NC}"
    echo ""
    
    check_dependencies
    clone_osx_kvm
    
    echo ""
    echo -e "${YELLOW}Choose setup option:${NC}"
    echo "1) Download and setup new macOS VM"
    echo "2) Create launch scripts only (macOS already downloaded)"
    echo "3) Setup network bridge (requires root)"
    read -p "Option [1-3]: " option
    
    case $option in
        1)
            download_macos
            setup_opencore
            create_vm_disk
            create_launch_script
            create_passthrough_script
            create_ios_dev_script
            setup_network_bridge
            ;;
        2)
            create_launch_script
            create_passthrough_script
            create_ios_dev_script
            ;;
        3)
            sudo "$VM_DIR/setup-bridge.sh"
            ;;
        *)
            echo -e "${RED}Invalid option${NC}"
            exit 1
            ;;
    esac
    
    echo ""
    echo -e "${GREEN}Setup complete!${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Launch VM: $VM_DIR/launch-macos.sh"
    echo "2. Install macOS following the on-screen instructions"
    echo "3. After installation, run inside VM: $VM_DIR/setup-ios-dev.sh"
    echo ""
    echo "Network access:"
    echo "- SSH: ssh user@localhost -p 2222"
    echo "- VNC: localhost:5900"
    echo "- Web: localhost:3000 (React Native)"
    echo ""
    echo -e "${YELLOW}Note: First boot will take time. Be patient!${NC}"
    echo -e "${YELLOW}Legal: Ensure compliance with Apple's EULA${NC}"
}

# Run main
main