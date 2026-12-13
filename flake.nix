{
  description = "Rust flake";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
    fenix = {
      url = "github:nix-community/fenix";
      inputs.nixpkgs.follows = "nixpkgs";
    };
  };

  outputs =
    {
      nixpkgs,
      flake-utils,
      fenix,
      ...
    }:
    let
      overlay =
        final: prev:
        let
          fenixPkgs = fenix.packages.${final.system};
        in
        {
          rustToolchain =
            with fenixPkgs;
            combine (
              with latest;
              [
                clippy
                rustc
                cargo
                rustfmt
                rust-src
              ] ++ [
                targets.wasm32-unknown-unknown.latest.rust-std
              ]
            );
        };
    in
    {
      overlays.default = overlay;
    }
    // flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = import nixpkgs {
          inherit system;
          overlays = [ overlay ];
        };
      in
      {
        devShells.default = pkgs.mkShell {
          packages = with pkgs; [
            rustToolchain
            openssl
            pkg-config
            cargo-deny
            cargo-edit
            cargo-watch
            rust-analyzer
            diesel-cli

            # WebAssembly
            wasm-pack
            wasm-bindgen-cli
            wasm-tools
            binaryen

            # Frontend
            nodejs_22
            pnpm
            typescript-language-server
            vscode-langservers-extracted
            oxlint
          ];

          shellHook = ''
            export RUST_SRC_PATH="${pkgs.rustToolchain}/lib/rustlib/src/rust/library"
          '';
        };
      }
    );
}
