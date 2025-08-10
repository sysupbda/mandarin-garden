#!/bin/bash
# Direct QEMU launcher for Taiwan Garden Development
# Minimal KVM setup without libvirt dependency

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

# Configuration
VM_NAME="taiwan-garden-dev"
VM_DIR="$HOME/personal/projects/taiwan-garden/vms"
DISK_IMG="$VM_DIR/images/$VM_NAME.qcow2"
ISO_DIR="$VM_DIR/iso"
SHARED_DIR="$VM_DIR/shared"
VNC_DISPLAY=":1"
SPICE_PORT="5930"
SSH_PORT="2222"
MONITOR_PORT="4444"

# VM Specifications
MEMORY="8G"
CPUS="4"
DISK_SIZE="50G"

# Display header
echo -e "${GREEN}Taiwan Garden QEMU/KVM Launcher${NC}"
echo "================================"

# Check for KVM
check_kvm() {
    if [[ ! -e /dev/kvm ]]; then
        echo -e "${RED}Error: KVM not available${NC}"
        echo "Please ensure:"
        echo "1. CPU virtualization is enabled in BIOS"
        echo "2. KVM modules are loaded (modprobe kvm kvm_intel/kvm_amd)"
        exit 1
    fi
    echo -e "${GREEN}✓ KVM available${NC}"
}

# Create directories
setup_directories() {
    echo -e "${YELLOW}Setting up directories...${NC}"
    mkdir -p "$VM_DIR"/{images,iso,shared,logs,snapshots}
    echo -e "${GREEN}✓ Directories created${NC}"
}

# Create disk image if it doesn't exist
create_disk() {
    if [[ ! -f "$DISK_IMG" ]]; then
        echo -e "${YELLOW}Creating disk image...${NC}"
        qemu-img create -f qcow2 "$DISK_IMG" "$DISK_SIZE"
        echo -e "${GREEN}✓ Disk image created: $DISK_IMG${NC}"
    else
        echo -e "${GREEN}✓ Using existing disk: $DISK_IMG${NC}"
    fi
}

# Network setup (TAP interface for better performance)
setup_network() {
    echo -e "${YELLOW}Setting up network...${NC}"
    
    # Create network setup script
    cat > "$VM_DIR/scripts/setup-tap.sh" << 'EOF'
#!/bin/bash
# Setup TAP network interface for VM

TAP_DEVICE="tap-taiwan"
BRIDGE="br-taiwan"

# Check if running as root
if [[ $EUID -ne 0 ]]; then
   echo "This script must be run as root for network setup"
   exit 1
fi

# Create bridge if it doesn't exist
if ! ip link show "$BRIDGE" &> /dev/null; then
    ip link add name "$BRIDGE" type bridge
    ip addr add 192.168.100.1/24 dev "$BRIDGE"
    ip link set "$BRIDGE" up
    
    # Enable NAT
    echo 1 > /proc/sys/net/ipv4/ip_forward
    iptables -t nat -A POSTROUTING -o $(ip route | grep default | awk '{print $5}') -j MASQUERADE
    iptables -A FORWARD -i "$BRIDGE" -j ACCEPT
fi

# Create TAP interface
if ! ip link show "$TAP_DEVICE" &> /dev/null; then
    ip tuntap add "$TAP_DEVICE" mode tap user $SUDO_USER
    ip link set "$TAP_DEVICE" master "$BRIDGE"
    ip link set "$TAP_DEVICE" up
fi

echo "Network setup complete"
echo "Bridge: $BRIDGE (192.168.100.1)"
echo "TAP: $TAP_DEVICE"
EOF
    
    chmod +x "$VM_DIR/scripts/setup-tap.sh"
    
    # Use user-mode networking if TAP not available
    if [[ $EUID -ne 0 ]]; then
        echo -e "${YELLOW}Using user-mode networking (no root required)${NC}"
        echo -e "${YELLOW}For better performance, run: sudo $VM_DIR/scripts/setup-tap.sh${NC}"
    fi
}

# Launch VM function
launch_vm() {
    local MODE=$1
    local ISO_PATH=$2
    
    echo -e "${GREEN}Launching VM in $MODE mode...${NC}"
    
    # Base QEMU command
    QEMU_CMD="qemu-system-x86_64 \
        -name $VM_NAME \
        -enable-kvm \
        -cpu host \
        -smp $CPUS \
        -m $MEMORY \
        -machine q35,accel=kvm \
        -device virtio-balloon \
        -device virtio-rng-pci"
    
    # UEFI firmware (if available)
    if [[ -f /usr/share/OVMF/OVMF_CODE.fd ]]; then
        QEMU_CMD="$QEMU_CMD \
            -drive if=pflash,format=raw,readonly=on,file=/usr/share/OVMF/OVMF_CODE.fd \
            -drive if=pflash,format=raw,file=$VM_DIR/images/$VM_NAME-vars.fd"
        
        # Create VARS file if it doesn't exist
        if [[ ! -f "$VM_DIR/images/$VM_NAME-vars.fd" ]]; then
            cp /usr/share/OVMF/OVMF_VARS.fd "$VM_DIR/images/$VM_NAME-vars.fd"
        fi
    else
        echo -e "${YELLOW}UEFI firmware not found, using BIOS${NC}"
    fi
    
    # Storage
    QEMU_CMD="$QEMU_CMD \
        -device virtio-scsi-pci,id=scsi0 \
        -device scsi-hd,drive=hd0 \
        -drive file=$DISK_IMG,if=none,id=hd0,format=qcow2,cache=writeback"
    
    # Add ISO if provided
    if [[ -n "$ISO_PATH" ]] && [[ -f "$ISO_PATH" ]]; then
        QEMU_CMD="$QEMU_CMD \
            -cdrom $ISO_PATH \
            -boot d"
    fi
    
    # Network (try TAP first, fallback to user mode)
    if ip link show tap-taiwan &> /dev/null; then
        QEMU_CMD="$QEMU_CMD \
            -netdev tap,id=net0,ifname=tap-taiwan,script=no,downscript=no \
            -device virtio-net-pci,netdev=net0,mac=52:54:00:12:34:56"
    else
        QEMU_CMD="$QEMU_CMD \
            -netdev user,id=net0,hostfwd=tcp::$SSH_PORT-:22,hostfwd=tcp::8080-:80,hostfwd=tcp::3000-:3000 \
            -device virtio-net-pci,netdev=net0"
    fi
    
    # Graphics and audio
    QEMU_CMD="$QEMU_CMD \
        -vga virtio \
        -display sdl,gl=on \
        -device intel-hda \
        -device hda-duplex"
    
    # SPICE server for remote access
    QEMU_CMD="$QEMU_CMD \
        -spice port=$SPICE_PORT,disable-ticketing=on \
        -device virtio-serial-pci \
        -device virtserialport,chardev=spicechannel0,name=com.redhat.spice.0 \
        -chardev spicevmc,id=spicechannel0,name=vdagent"
    
    # Monitor for VM management
    QEMU_CMD="$QEMU_CMD \
        -monitor telnet:127.0.0.1:$MONITOR_PORT,server,nowait"
    
    # USB support
    QEMU_CMD="$QEMU_CMD \
        -device qemu-xhci \
        -device usb-tablet"
    
    # Shared folder (9p filesystem)
    QEMU_CMD="$QEMU_CMD \
        -fsdev local,id=shared,path=$SHARED_DIR,security_model=passthrough \
        -device virtio-9p-pci,fsdev=shared,mount_tag=host-share"
    
    # Performance optimizations
    QEMU_CMD="$QEMU_CMD \
        -object iothread,id=iothread0 \
        -device virtio-blk-pci,drive=hd0,iothread=iothread0"
    
    echo ""
    echo -e "${GREEN}Starting VM with:${NC}"
    echo "  Memory: $MEMORY"
    echo "  CPUs: $CPUS"
    echo "  Disk: $DISK_IMG"
    echo "  SSH: localhost:$SSH_PORT"
    echo "  SPICE: localhost:$SPICE_PORT"
    echo "  Monitor: telnet localhost $MONITOR_PORT"
    echo ""
    echo -e "${YELLOW}Press Ctrl+Alt+G to release mouse${NC}"
    echo -e "${YELLOW}Press Ctrl+Alt+F to toggle fullscreen${NC}"
    echo ""
    
    # Launch QEMU
    $QEMU_CMD
}

# VM management commands
case "${1:-launch}" in
    install)
        if [[ -z "$2" ]]; then
            echo -e "${RED}Please provide ISO path${NC}"
            echo "Usage: $0 install /path/to/os.iso"
            exit 1
        fi
        check_kvm
        setup_directories
        create_disk
        setup_network
        launch_vm "install" "$2"
        ;;
    
    launch)
        check_kvm
        setup_directories
        create_disk
        setup_network
        launch_vm "normal" ""
        ;;
    
    snapshot)
        SNAPSHOT_NAME="${2:-snapshot-$(date +%Y%m%d-%H%M%S)}"
        echo -e "${YELLOW}Creating snapshot: $SNAPSHOT_NAME${NC}"
        qemu-img snapshot -c "$SNAPSHOT_NAME" "$DISK_IMG"
        echo -e "${GREEN}Snapshot created${NC}"
        qemu-img snapshot -l "$DISK_IMG"
        ;;
    
    restore)
        if [[ -z "$2" ]]; then
            echo "Available snapshots:"
            qemu-img snapshot -l "$DISK_IMG"
            exit 1
        fi
        echo -e "${YELLOW}Restoring snapshot: $2${NC}"
        qemu-img snapshot -a "$2" "$DISK_IMG"
        echo -e "${GREEN}Snapshot restored${NC}"
        ;;
    
    monitor)
        echo -e "${GREEN}Connecting to QEMU monitor...${NC}"
        echo "Commands: info status, info network, savevm, loadvm, quit"
        telnet localhost $MONITOR_PORT
        ;;
    
    spice)
        echo -e "${GREEN}Connecting via SPICE...${NC}"
        remote-viewer spice://localhost:$SPICE_PORT
        ;;
    
    ssh)
        echo -e "${GREEN}Connecting via SSH...${NC}"
        ssh -p $SSH_PORT user@localhost
        ;;
    
    setup-network)
        echo -e "${YELLOW}Setting up TAP network (requires root)${NC}"
        sudo "$VM_DIR/scripts/setup-tap.sh"
        ;;
    
    *)
        echo "Usage: $0 {install|launch|snapshot|restore|monitor|spice|ssh|setup-network}"
        echo ""
        echo "Commands:"
        echo "  install <iso>  - Install OS from ISO"
        echo "  launch        - Launch VM normally"
        echo "  snapshot      - Create snapshot"
        echo "  restore       - Restore snapshot"
        echo "  monitor       - Connect to QEMU monitor"
        echo "  spice         - Connect via SPICE viewer"
        echo "  ssh           - SSH into VM"
        echo "  setup-network - Setup TAP network (requires root)"
        exit 1
        ;;
esac