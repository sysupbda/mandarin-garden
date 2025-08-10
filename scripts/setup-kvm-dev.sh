#!/bin/bash
# Taiwan Garden Development Environment Setup
# Inspired by OSX-KVM project for virtualization testing

set -e

GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m'

echo -e "${GREEN}Taiwan Garden KVM Development Environment Setup${NC}"
echo "================================================"

# Check if running on Linux
if [[ "$OSTYPE" != "linux-gnu"* ]]; then
    echo -e "${RED}This script requires Linux with KVM support${NC}"
    exit 1
fi

# Check for KVM support
check_kvm() {
    echo -e "${YELLOW}Checking KVM support...${NC}"
    
    if ! grep -E 'vmx|svm' /proc/cpuinfo > /dev/null; then
        echo -e "${RED}CPU doesn't support virtualization${NC}"
        exit 1
    fi
    
    if ! lsmod | grep -E 'kvm_intel|kvm_amd' > /dev/null; then
        echo -e "${YELLOW}KVM modules not loaded. Loading...${NC}"
        sudo modprobe kvm
        if grep vmx /proc/cpuinfo > /dev/null; then
            sudo modprobe kvm_intel
        else
            sudo modprobe kvm_amd
        fi
    fi
    
    echo -e "${GREEN}KVM is available${NC}"
}

# Install required packages
install_packages() {
    echo -e "${YELLOW}Installing required packages...${NC}"
    
    # Detect package manager
    if command -v apt-get &> /dev/null; then
        PKG_MANAGER="apt-get"
        PACKAGES="qemu-kvm qemu-utils libvirt-daemon-system libvirt-clients bridge-utils virt-manager ovmf"
    elif command -v dnf &> /dev/null; then
        PKG_MANAGER="dnf"
        PACKAGES="qemu-kvm qemu-img libvirt virt-install bridge-utils virt-manager edk2-ovmf"
    elif command -v pacman &> /dev/null; then
        PKG_MANAGER="pacman"
        PACKAGES="qemu libvirt bridge-utils virt-manager edk2-ovmf"
    else
        echo -e "${RED}Unsupported package manager${NC}"
        exit 1
    fi
    
    if [[ "$PKG_MANAGER" == "pacman" ]]; then
        sudo $PKG_MANAGER -S --noconfirm $PACKAGES
    else
        sudo $PKG_MANAGER install -y $PACKAGES
    fi
    
    # Add user to required groups
    sudo usermod -aG kvm,libvirt $USER
    echo -e "${GREEN}Packages installed${NC}"
}

# Create VM directory structure
setup_directories() {
    echo -e "${YELLOW}Setting up VM directories...${NC}"
    
    VM_DIR="$HOME/personal/projects/taiwan-garden/vms"
    mkdir -p "$VM_DIR"/{images,scripts,configs,shared}
    
    echo -e "${GREEN}Directories created at $VM_DIR${NC}"
}

# Create base VM configuration
create_vm_config() {
    echo -e "${YELLOW}Creating VM configuration...${NC}"
    
    cat > "$VM_DIR/configs/base-vm.xml" << 'EOF'
<domain type='kvm' xmlns:qemu='http://libvirt.org/schemas/domain/qemu/1.0'>
  <name>taiwan-garden-dev</name>
  <memory unit='GiB'>8</memory>
  <vcpu>4</vcpu>
  <os>
    <type arch='x86_64' machine='q35'>hvm</type>
    <loader readonly='yes' type='pflash'>/usr/share/OVMF/OVMF_CODE.fd</loader>
    <nvram>/var/lib/libvirt/qemu/nvram/taiwan-garden-dev_VARS.fd</nvram>
  </os>
  <features>
    <acpi/>
    <apic/>
    <vmport state='off'/>
  </features>
  <cpu mode='host-passthrough' check='none'>
    <topology sockets='1' dies='1' cores='4' threads='1'/>
  </cpu>
  <devices>
    <emulator>/usr/bin/qemu-system-x86_64</emulator>
    <disk type='file' device='disk'>
      <driver name='qemu' type='qcow2'/>
      <source file='/home/flame/personal/projects/taiwan-garden/vms/images/taiwan-garden-dev.qcow2'/>
      <target dev='vda' bus='virtio'/>
      <address type='pci' domain='0x0000' bus='0x04' slot='0x00' function='0x0'/>
    </disk>
    <interface type='network'>
      <mac address='52:54:00:TW:GA:01'/>
      <source network='default'/>
      <model type='virtio'/>
    </interface>
    <graphics type='spice' autoport='yes'>
      <listen type='address'/>
      <image compression='off'/>
    </graphics>
    <video>
      <model type='virtio' heads='1' primary='yes'>
        <acceleration accel3d='yes'/>
      </model>
    </video>
    <sound model='ich9'>
      <address type='pci' domain='0x0000' bus='0x00' slot='0x1b' function='0x0'/>
    </sound>
    <channel type='spicevmc'>
      <target type='virtio' name='com.redhat.spice.0'/>
    </channel>
    <input type='tablet' bus='usb'/>
    <memballoon model='virtio'/>
    <rng model='virtio'>
      <backend model='random'>/dev/urandom</backend>
    </rng>
  </devices>
  <qemu:commandline>
    <qemu:arg value='-device'/>
    <qemu:arg value='usb-host,vendorid=0x05ac,productid=0x12a8'/>
  </qemu:commandline>
</domain>
EOF
    
    echo -e "${GREEN}VM configuration created${NC}"
}

# Create network bridge configuration
create_network_config() {
    echo -e "${YELLOW}Creating network configuration...${NC}"
    
    cat > "$VM_DIR/configs/network-bridge.xml" << 'EOF'
<network>
  <name>taiwan-garden-net</name>
  <forward mode='nat'>
    <nat>
      <port start='1024' end='65535'/>
    </nat>
  </forward>
  <bridge name='virbr-tw' stp='on' delay='0'/>
  <mac address='52:54:00:TW:00:01'/>
  <ip address='192.168.122.1' netmask='255.255.255.0'>
    <dhcp>
      <range start='192.168.122.2' end='192.168.122.254'/>
      <host mac='52:54:00:TW:GA:01' name='taiwan-garden-dev' ip='192.168.122.100'/>
    </dhcp>
  </ip>
</network>
EOF
    
    echo -e "${GREEN}Network configuration created${NC}"
}

# Create helper scripts
create_helper_scripts() {
    echo -e "${YELLOW}Creating helper scripts...${NC}"
    
    # VM launcher script
    cat > "$VM_DIR/scripts/launch-dev-vm.sh" << 'EOF'
#!/bin/bash
# Launch Taiwan Garden Development VM

VM_NAME="taiwan-garden-dev"
VM_DIR="$(dirname $(dirname $(realpath $0)))"

echo "Starting Taiwan Garden Development VM..."

# Check if VM exists
if ! virsh list --all | grep -q "$VM_NAME"; then
    echo "VM not found. Creating from configuration..."
    virsh define "$VM_DIR/configs/base-vm.xml"
fi

# Start VM if not running
if ! virsh list | grep -q "$VM_NAME"; then
    virsh start "$VM_NAME"
    echo "VM started successfully"
else
    echo "VM is already running"
fi

# Connect to VM console
echo "Connecting to VM console..."
virt-viewer "$VM_NAME" &

# Display VM info
echo ""
echo "VM Information:"
echo "==============="
virsh dominfo "$VM_NAME"
echo ""
echo "Network: 192.168.122.100"
echo "SSH: ssh user@192.168.122.100"
EOF
    
    chmod +x "$VM_DIR/scripts/launch-dev-vm.sh"
    
    # VM stop script
    cat > "$VM_DIR/scripts/stop-dev-vm.sh" << 'EOF'
#!/bin/bash
# Stop Taiwan Garden Development VM

VM_NAME="taiwan-garden-dev"

echo "Stopping Taiwan Garden Development VM..."

if virsh list | grep -q "$VM_NAME"; then
    virsh shutdown "$VM_NAME"
    echo "VM shutdown initiated"
else
    echo "VM is not running"
fi
EOF
    
    chmod +x "$VM_DIR/scripts/stop-dev-vm.sh"
    
    # Snapshot script
    cat > "$VM_DIR/scripts/snapshot-vm.sh" << 'EOF'
#!/bin/bash
# Create VM snapshot

VM_NAME="taiwan-garden-dev"
SNAPSHOT_NAME="snapshot-$(date +%Y%m%d-%H%M%S)"

echo "Creating snapshot: $SNAPSHOT_NAME"
virsh snapshot-create-as "$VM_NAME" "$SNAPSHOT_NAME" --description "Taiwan Garden dev snapshot"

echo "Snapshot created successfully"
virsh snapshot-list "$VM_NAME"
EOF
    
    chmod +x "$VM_DIR/scripts/snapshot-vm.sh"
    
    echo -e "${GREEN}Helper scripts created${NC}"
}

# Create development environment setup inside VM
create_dev_env_script() {
    echo -e "${YELLOW}Creating in-VM development setup script...${NC}"
    
    cat > "$VM_DIR/shared/setup-taiwan-garden.sh" << 'EOF'
#!/bin/bash
# Taiwan Garden Development Environment Setup (Inside VM)

set -e

echo "Setting up Taiwan Garden development environment..."

# Install Node.js and npm
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install Rust
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y
source "$HOME/.cargo/env"

# Install AWS CLI
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"
unzip awscliv2.zip
sudo ./aws/install
rm -rf awscliv2.zip aws/

# Install project dependencies
cd /home/user/taiwan-garden

# Backend dependencies
cd backend
cargo build --release

# Frontend dependencies
cd ../web/landing
npm install

cd ../mobile/observer-app
npm install

# Install testing tools
npm install -g playwright
playwright install chromium

echo "Development environment setup complete!"
EOF
    
    chmod +x "$VM_DIR/shared/setup-taiwan-garden.sh"
    
    echo -e "${GREEN}Development environment script created${NC}"
}

# Main execution
main() {
    echo -e "${GREEN}Starting Taiwan Garden KVM Development Setup${NC}"
    echo ""
    
    check_kvm
    install_packages
    setup_directories
    create_vm_config
    create_network_config
    create_helper_scripts
    create_dev_env_script
    
    echo ""
    echo -e "${GREEN}Setup complete!${NC}"
    echo ""
    echo "Next steps:"
    echo "1. Log out and back in for group changes to take effect"
    echo "2. Download a base OS image to: $VM_DIR/images/"
    echo "3. Create VM disk: qemu-img create -f qcow2 $VM_DIR/images/taiwan-garden-dev.qcow2 50G"
    echo "4. Launch VM: $VM_DIR/scripts/launch-dev-vm.sh"
    echo ""
    echo "The VM will have:"
    echo "- 8GB RAM, 4 CPU cores"
    echo "- 50GB disk space"
    echo "- Network bridge with NAT"
    echo "- SPICE graphics for better performance"
    echo "- USB passthrough support"
    echo ""
    echo "Helper scripts available in: $VM_DIR/scripts/"
}

# Run main function
main