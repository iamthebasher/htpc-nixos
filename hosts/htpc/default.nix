{ config, lib, pkgs, inputs, ... }:

{
  imports = [
    ./hardware-configuration.nix
    ./disko.nix # partitions + fileSystems (GPT, ESP, ext4 root)
    ../../modules
    ../../home/default.nix

    # Uncomment once secrets/htpc.yaml exists (see README "Secrets setup").
    # It declares the sops secrets and turns on the modules that need them
    # (ProtonVPN, IPTV). Kept out until then because sops-nix refuses to
    # build if a declared secrets file is missing.
    # ./secrets.nix
  ];

  # --- this machine's feature toggles ---
  services.htpc = {
    hardware.nvidia.enable = true;
    hardware.input = {
      logging.enable = true; # journalctl -u input-udev-log
      tools.enable = true; # evtest, libinput, input-report
      remotes.mx3Pro.enable = true;
    };

    # Hyprland, straight from boot: getty auto-logs in `htpc` on tty1, the
    # login shell starts Hyprland (no display manager, same as Balthasar)
    desktop.hyprland = {
      enable = true;
      autologin.user = "htpc";
      monitor = {
        output = "HDMI-A-1"; # the LG TV; check with `hyprctl monitors`
        # its fastest 4K mode; "preferred" picked 60 Hz. Tested live 2026-11-21
        mode = "3840x2160@119.88";
        bitdepth = 10;
        # 4K drawn as a 1920x1080 desktop: apps and text at TV size.
        # Video still plays at native 4K (fullscreen mpv isn't scaled)
        scale = 2;
      };
      # start windowed otherwise. Fred TV is the dev.fredol.open-tv flatpak;
      # Stremio Enhanced's class is io.github.revenge977.StremioLinuxShellEnhanced
      # (fullscreen also hides its GTK title bar)
      # Sober (Roblox) is org.vinegarhq.Sober
      # VacuumTube (YouTube TV UI) is rocks.shy.VacuumTube
      fullscreenApps = [ "moonlight" "open-tv" "StremioLinuxShellEnhanced" "sober" "vacuumtube" ];
      # TV in HDR while these are open. Empty for now: the RTX 3070 can't give
      # Moonlight an HDR10 output on Wayland (washed out), so streams are SDR.
      # Back to [ "moonlight" ] with an AMD card.
      hdrApps = [ ];
      # the TV UI (files/quickshell): home screen, ribbon, launcher, settings
      shell.enable = true;
    };

    media = {
      mpv.enable = true;
      stremio = {
        enable = true;
        # Stremio Enhanced on the native GTK/WebKit shell, built from source
        # in this repo (replaced the Electron AppImage 2026-11-19; upstream is
        # moving to this one). Plugins deployed and enabled in home/default.nix
        package = pkgs.callPackage ../../pkgs/stremio-linux-shell-enhanced { };
        mpvHandoff.enable = true;
      };
      # Off 2026-12-07: nothing uses it yet. Streams come from the StremThru
      # Torz addon on each person's Stremio account.
      aiostreams.enable = false;

      arr = {
        enable = true;
        bazarr.enable = true;
      };
      jellyfin = {
        server.enable = true;
        client.enable = true;
        desktop.enable = true; # the couch client, on the dock in TV mode
      };

      dvd = {
        play.enable = true;
        # off 2026-11-19: nixpkgs' makemkv-oss 2.0.0 fails with a hash mismatch
        # (upstream re-uploaded the tarball). Turn back on once nixpkgs fixes it
        rip.enable = false;
      };
      ota.enable = false; # no tuner yet — flip on once an HDHomeRun is on the LAN

      # iptv.enable (the `iptv` mpv launcher) is set in ./secrets.nix — it
      # needs the playlist URL secret. Fred TV, the main IPTV app, is below.
    };

    gaming = {
      steam.enable = true;
      moonlight.enable = true; # streams from Sunshine on Balthasar
      # hold Home on the remote: quit the game on Balthasar, close Moonlight
      moonlight.host = "192.168.50.134";
      heroic.enable = true;
      lutris.enable = true;
    };

    system.fakeHwclock.enable = true;
    # flatpaks update every 6 hours, or now from Settings > Update apps
    system.flatpakUpdate.enable = true;

    network.tailscale.enable = true; # `sudo tailscale up` once to log in

    # Whole-system ProtonVPN with a killswitch. Nothing leaves the box except
    # through the tunnel, the LAN, Tailscale or `novpn`.
    network.protonvpn = {
      enable = true;
      # A root-only file put on the box by hand (chmod 600), never in the repo.
      # It moves to sops (./secrets.nix) once sops is set up. It is a string,
      # not a Nix path, so the key is never copied into the Nix store.
      privateKeyFile = "/var/lib/protonvpn/private.key";

      # From this machine's own Proton WireGuard export (a P2P server, not
      # Balthasar's key). These are not secret: only the private key is.
      interfaceAddress = [ "10.2.0.2/32" "2a07:b944::2:2/128" ];
      dns = [ "10.2.0.1" "2a07:b944::2:1" ];
      peerPublicKey = "+9owkp2UcdRUGMNQC2x0pM5mMPRtm39gb2lIsJ92nBU=";
      endpoint = "149.88.30.30:51820";

      # the home LAN: SSH from Balthasar, Moonlight, phones
      lanSubnets = [ "192.168.50.0/24" ];

      # `novpn <command>` runs one program outside the tunnel, for apps that
      # refuse VPN addresses
      splitTunnel = {
        enable = true;
        users = [ "htpc" ];
      };
    };
  };

  # Fred TV (Open TV) for IPTV — flathub only, not in nixpkgs. Installed
  # declaratively by nix-flatpak; the playlist is added in-app.
  # Caveat: the flatpak bundles its own mpv inside the sandbox, so it does
  # NOT go through mpv-htpc / files/mpv shaders. TODO: check whether Fred
  # TV's mpv settings can reach the host mpv-htpc (flatpak-spawn --host),
  # or accept that IPTV is the one source outside the shared pipeline.
  # sub-font in files/mpv/mpv.conf
  fonts.packages = [ pkgs.roboto ];

  services.flatpak = {
    enable = true;
    packages = [
      "dev.fredol.open-tv"
      # Sober: Roblox's Android client in a Linux runtime (Roblox has no
      # Linux client). Flathub only. Sign in on first launch; it takes a
      # controller. Ribbon tile "Roblox" in files/quickshell/Config.qml
      "org.vinegarhq.Sober"
      # VacuumTube: the YouTube TV web app (youtube.com/tv) in a desktop
      # window, with its own ad block and SponsorBlock. It replaced FreeTube +
      # mpv: yt-dlp breaks too often to rely on. Flathub only. Ribbon tile
      # "YouTube" in files/quickshell/Config.qml
      "rocks.shy.VacuumTube"
    ];
    # updates: services.htpc.system.flatpakUpdate (above), not nix-flatpak's
  };

  # nvidia drivers, steam, etc. Must be set as a module option — see the
  # comment in flake.nix's let block for why it can't live there.
  nixpkgs.config.allowUnfree = true;

  # `nix shell`, `nix flake ...` etc. on the box itself (nixos-rebuild --flake
  # enables these for its own run only)
  nix.settings.experimental-features = [ "nix-command" "flakes" ];

  networking.hostName = "htpc";
  time.timeZone = "America/New_York"; # adjust if this ever isn't true

  # Limine on UEFI (2026-11-20, with the disko reinstall; was GRUB on
  # BIOS/MBR). The ESP is /boot (disko.nix). The menu shows the last
  # generations so a bad build can be picked around. The old GRUB menu
  # skipped its timeout, so it's explicit here.
  boot.loader.limine = {
    enable = true;
    efiSupport = true;
    maxGenerations = 10;
  };
  boot.loader.efi.canTouchEfiVariables = true;
  boot.loader.timeout = 5;

  zramSwap.enable = true; # compressed swap in RAM; no swap partition (disko.nix)

  networking.networkmanager.enable = true;

  users.users.htpc = {
    isNormalUser = true;
    extraGroups = [
      "wheel" # sudo — without it there's no way to rebuild after switching
      "networkmanager"
      "video"
      "audio"
      "cdrom" # DVD playback/ripping
      config.services.htpc.media.library.group # read/manage the media library
    ];
    # set a password with `passwd` post-install, or hash one in here via
    # hashedPasswordFile pointed at a sops secret
  };

  # sudo needs no password for the wheel group. Claude works on this box over
  # SSH from Balthasar and cannot type a password. A rule for nixos-rebuild
  # alone gives no extra safety: a rebuild can already change anything as root.
  # SSH is key-only, so only Balthasar's key gets this access.
  security.sudo.wheelNeedsPassword = false;

  # SSH from Balthasar, for working on the box without walking to the TV
  # (logs, hyprctl, quickshell prototyping). Key-only: no passwords, no
  # root login. Once secrets.nix turns the killswitch on, lanSubnets is
  # what still lets it in.
  services.openssh = {
    enable = true;
    settings = {
      PasswordAuthentication = false;
      KbdInteractiveAuthentication = false;
      PermitRootLogin = "no";
    };
  };
  users.users.htpc.openssh.authorizedKeys.keys = [
    "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAII4qCurqLwND1LFHEN4m/Mc3aImyW5DAziGSICCjfzUl balthasar"
  ];

  # for editing secrets/htpc.yaml on the box itself (`sops secrets/htpc.yaml`)
  environment.systemPackages = [
    pkgs.sops pkgs.age
    # Icon theme shared with Balthasar: Strata (interface icons in the
    # theme's accent, generated) over Conflux (app icons). The quickshell UI
    # uses it (`//@ pragma IconTheme Strata` in files/quickshell/shell.qml).
    (pkgs.callPackage ../../pkgs/strata-icon-theme { strataSrc = inputs.strata; })
    (pkgs.callPackage ../../pkgs/conflux-icon-theme { })
    # Strata file manager, just in case (USB drives, the media library)
    inputs.strata.packages.${pkgs.stdenv.hostPlatform.system}.default
  ];
  # it answers org.freedesktop.FileManager1 ("Show in folder" from other apps)
  services.dbus.packages = [ inputs.strata.packages.${pkgs.stdenv.hostPlatform.system}.default.fileManagerService ];

  # pull this repo on the box itself (`git pull && nixos-rebuild switch`)
  programs.git.enable = true;

  programs.firefox.enable = true;
  programs.neovim.enable = true;

  system.stateVersion = "25.11"; # from the HTPC's original install — never change it
}
