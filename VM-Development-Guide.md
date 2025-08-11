# Taiwan Garden VM Development Environment

A comprehensive Guix-based virtualization setup for testing the Taiwan Mandarin learning system across multiple platforms.

## Overview

This configuration provides a reproducible, declarative approach to VM management using GNU Guix, specifically optimized for testing the Taiwan Garden project's cross-platform compatibility.

### Key Features

- **Reproducible VM configurations** using Guix G-expressions
- **Cross-platform testing** (macOS, Windows, Linux)
- **Taiwan Garden optimizations** (port forwarding, audio processing, iPad Pro simulation)
- **Declarative management** with version-controlled configurations
- **Container isolation** for additional security
- **Automated test suites** for comprehensive validation

## Directory Structure

```
~/.config/guix/
├── manifests/modules/virtualization.scm    # Virtualization packages
├── home-services/vm-management.scm         # Home service configuration
└── system-services/virtualization-system.scm  # System-level services

~/personal/projects/taiwan-garden/
├── manifest.scm                            # Project-specific packages
├── scripts/vm-setup.scm                    # VM management script
└── VM-Development-Guide.md                 # This guide

~/VMs/taiwan-garden/                        # VM disk images
~/ISOs/                                     # Installation media
~/.config/taiwan-garden-vms/               # VM configurations
```

## Installation

### 1. Install Virtualization Packages

```bash
# Add virtualization module to your home configuration
cd ~/.config/guix/manifests/modules
# virtualization.scm is already created

# Update your home configuration to include virtualization packages
guix home reconfigure ~/.config/guix/home-complete-final.scm
```

### 2. Set Up System Services (Requires Sudo)

Add the following to `/etc/config.scm`:

```scheme
;; Add to services list
(service libvirt-service-type
         (libvirt-configuration
           (unix-sock-group "libvirt")
           (listen-tls? #f)
           (listen-tcp? #f)))
(service virtlog-service-type)
(service spice-vdagent-service-type)

;; Add to user account supplementary-groups
(supplementary-groups 
  (append '("wheel" "netdev" "audio" "video" "kvm" "libvirt")
          %base-groups))

;; Add kernel arguments for virtualization
(kernel-arguments 
  (append '("intel_iommu=on" "iommu=pt" "kvm-intel.nested=1")
          %default-kernel-arguments))
```

Then reconfigure:
```bash
sudo guix system reconfigure /etc/config.scm
```

### 3. Initialize VM Environment

```bash
cd ~/personal/projects/taiwan-garden
./scripts/vm-setup.scm init
```

## Usage

### Create VMs

```bash
# Create macOS VM for Safari testing
./scripts/vm-setup.scm create-macos taiwan-garden-macos

# Create Windows VM for Edge testing  
./scripts/vm-setup.scm create-windows taiwan-garden-windows

# Create Linux VM for Chrome/Firefox testing
./scripts/vm-setup.scm create-linux taiwan-garden-ubuntu ubuntu
```

### Launch VMs

```bash
# Launch from generated scripts
~/.config/taiwan-garden-vms/launch-taiwan-garden-macos.sh

# Or use the home service scripts
vm-launcher macos taiwan-garden-macos
vm-launcher windows taiwan-garden-windows
vm-launcher linux taiwan-garden-ubuntu ubuntu
```

### Run Test Suite

```bash
# Create comprehensive test suite
./scripts/vm-setup.scm test-suite

# Run the test suite
~/.config/taiwan-garden-vms/run-test-suite.sh
```

## Taiwan Garden Specific Features

### Network Configuration

All VMs are configured with port forwarding for Taiwan Garden:
- **Port 3000**: Development server
- **Port 8080**: Production server  
- **Port 5900**: VNC access (macOS)
- **Port 3389**: RDP access (Windows)
- **Port 22**: SSH access (Linux)

### macOS VM Features

- **iPad Pro M1+ simulation** for testing tablet-specific features
- **Safari testing** with WebKit engine
- **Audio processing** optimized for Mandarin pronunciation
- **Metal acceleration** for 3D visualization features

### Performance Optimizations

- **KVM acceleration** enabled on all VMs
- **Nested virtualization** support
- **Hardware-assisted audio** processing
- **GPU passthrough** preparation for 3D features

## Testing Workflows

### 1. Cross-Platform Pronunciation Testing

```bash
# Start all VMs
./scripts/vm-setup.scm test-suite

# Test Mandarin pronunciation across platforms
# - macOS: Safari + Web Speech API
# - Windows: Edge + Speech Recognition
# - Linux: Chrome + WebRTC
```

### 2. Audio Pipeline Validation

```bash
# Test audio processing on each platform
# - Microphone input quality
# - Real-time pronunciation analysis  
# - Tone detection accuracy
# - Background noise handling
```

### 3. 3D Visualization Performance

```bash
# Test WebGL 2.0 performance
# - Tree growth animations (60fps+)
# - Particle effects for learning rewards
# - Hardware acceleration validation
# - Memory usage optimization
```

## Container Isolation

For additional security, VMs can run inside containers:

```bash
# Run VM in Podman container
vm-container run taiwan-garden-macos

# Benefits:
# - Additional process isolation
# - Resource limits
# - Network sandboxing
# - Easier cleanup
```

## Advanced Configuration

### Custom VM Parameters

Edit generated launch scripts in `~/.config/taiwan-garden-vms/`:

```bash
# Add custom QEMU arguments
-device usb-audio,id=usb-audio  # USB audio passthrough
-device intel-hda,id=sound0     # High-definition audio
-netdev tap,id=net1,br=virbr0   # Bridge networking
```

### Network Bridge Setup

```bash
# Configure bridge networking (requires root)
sudo ip link add name virbr0 type bridge
sudo ip addr add 192.168.100.1/24 dev virbr0
sudo ip link set virbr0 up

# Enable IP forwarding
echo 1 | sudo tee /proc/sys/net/ipv4/ip_forward
```

### GPU Passthrough (Advanced)

For 3D acceleration testing:

```bash
# Identify GPU
lspci | grep VGA

# Add to kernel parameters in /etc/config.scm
"vfio-pci.ids=10de:1b80"  # Replace with your GPU ID

# Configure QEMU
-device vfio-pci,host=01:00.0
```

## Troubleshooting

### KVM Permission Issues

```bash
# Check KVM access
ls -l /dev/kvm
# Should show: crw-rw----+ 1 root kvm

# Add user to kvm group (already in config)
sudo usermod -a -G kvm,libvirt flame
```

### Network Connectivity Issues

```bash
# Check bridge status
ip link show virbr0

# Check iptables rules
sudo iptables -L -n

# Restart libvirt
sudo systemctl restart libvirtd
```

### VM Performance Issues

```bash
# Check CPU flags
cat /proc/cpuinfo | grep vmx  # Intel
cat /proc/cpuinfo | grep svm  # AMD

# Monitor VM performance
htop
iotop -o
```

### Audio Issues

```bash
# Check audio devices in VM
aplay -l
pactl list sinks

# Test microphone
arecord -f cd /tmp/test.wav
aplay /tmp/test.wav
```

## Security Considerations

### VM Isolation

- VMs run in user sessions (qemu:///session)
- No root privileges required for VM operations
- Network access limited to project-specific ports
- Disk images isolated in user directory

### Network Security

- Bridge network isolated to 192.168.100.0/24
- Firewall rules restrict VM-to-host communication
- VPN support for secure remote access
- No internet access from VMs by default

### Data Protection

- VM configurations version controlled
- Disk images backed up with snapshots
- Sensitive data encrypted at rest
- VM memory isolated from host

## Backup and Recovery

### Configuration Backup

```bash
# Backup Guix configurations
tar -czf guix-vm-config-$(date +%Y%m%d).tar.gz \
  ~/.config/guix/manifests/modules/virtualization.scm \
  ~/.config/guix/home-services/vm-management.scm \
  ~/.config/guix/system-services/virtualization-system.scm

# Backup project configurations  
tar -czf taiwan-garden-vm-$(date +%Y%m%d).tar.gz \
  ~/personal/projects/taiwan-garden/manifest.scm \
  ~/personal/projects/taiwan-garden/scripts/ \
  ~/.config/taiwan-garden-vms/
```

### VM Disk Backup

```bash
# Create VM snapshots
qemu-img snapshot -c snapshot1 ~/VMs/taiwan-garden/macos.qcow2

# Export VM for backup
qemu-img convert -f qcow2 -O qcow2 \
  ~/VMs/taiwan-garden/macos.qcow2 \
  ~/Backups/macos-$(date +%Y%m%d).qcow2
```

### Recovery Process

```bash
# Restore configurations
cd ~/.config/guix
tar -xzf guix-vm-config-YYYYMMDD.tar.gz

# Reconfigure home environment
guix home reconfigure ~/.config/guix/home-complete-final.scm

# Restore VM disks
cp ~/Backups/macos-YYYYMMDD.qcow2 ~/VMs/taiwan-garden/macos.qcow2
```

## Performance Tuning

### Host System Optimization

```bash
# CPU governor for performance
echo performance | sudo tee /sys/devices/system/cpu/cpu*/cpufreq/scaling_governor

# Disable CPU mitigations (if acceptable)
# Add to kernel parameters: mitigations=off

# Increase VM dirty ratio
echo 15 | sudo tee /proc/sys/vm/dirty_ratio
```

### VM-Specific Tuning

```bash
# Enable hugepages
echo 1024 | sudo tee /proc/sys/vm/nr_hugepages

# Add to VM launch scripts
-mem-prealloc -mem-path /dev/hugepages

# CPU pinning for dedicated cores
-smp 4,sockets=1,cores=4,threads=1
-object memory-backend-ram,id=ram,size=8G,prealloc=on,host-nodes=0,policy=bind
```

## Integration with Taiwan Garden

### Development Workflow

1. **Code Development**: Main development on Guix host
2. **Local Testing**: Quick tests using guix environment  
3. **Cross-Platform Validation**: Deploy to VMs for testing
4. **Performance Benchmarking**: Measure across all platforms
5. **User Acceptance Testing**: Simulate real user scenarios

### Automated CI/CD

```bash
# Automated testing pipeline
#!/bin/bash
set -e

# Start VMs
./scripts/vm-setup.scm test-suite &
VM_PID=$!

# Wait for VMs to be ready
sleep 60

# Run tests
npm run test:pronunciation:cross-platform
npm run test:audio:cross-platform  
npm run test:3d:cross-platform

# Generate report
npm run test:report

# Cleanup
kill $VM_PID
```

### Monitoring and Metrics

```bash
# Performance monitoring
htop &           # System resources
iotop -o &       # Disk I/O
nethogs &        # Network usage
watch -n 1 'cat /proc/loadavg'  # Load average

# VM-specific metrics
virsh dominfo taiwan-garden-macos
virsh domstats taiwan-garden-macos
```

## Conclusion

This Guix-based virtualization environment provides a robust, reproducible foundation for testing the Taiwan Garden Mandarin learning system across multiple platforms. The declarative configuration ensures consistent environments, while the specialized optimizations support the unique requirements of pronunciation analysis, 3D visualization, and audio processing.

The setup balances security, performance, and maintainability, making it suitable for both development and production testing workflows.