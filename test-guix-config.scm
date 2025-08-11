#!/usr/bin/env -S guix repl --
!#
;;; Test script for Taiwan Garden Guix VM configuration
;;; Validates configuration before applying to home environment

(use-modules (gnu home)
             (gnu home services)
             (guix gexp)
             (ice-9 format)
             (ice-9 match))

;; Add paths for testing
(add-to-load-path (string-append (getenv "HOME") "/.config/guix/packages"))
(add-to-load-path (string-append (getenv "HOME") "/.config/guix/home-services"))

(define (test-module-loads)
  "Test that all modules can be loaded"
  (format #t "Testing module loads...~%")
  (let ((modules '((vm-management)
                   (couchdb)
                   (rabbitmq)
                   (natscli)
                   (gh)
                   (glow)
                   (mdcat)
                   (claude-security-audit)
                   (am310-filter-chain))))
    (for-each 
      (lambda (mod)
        (format #t "  Loading ~a... " mod)
        (catch 'misc-error
          (lambda ()
            (resolve-module mod)
            (format #t "OK~%"))
          (lambda (key . args)
            (format #t "FAILED: ~a~%" args))))
      modules)))

(define (test-package-manifests)
  "Test that package manifest files exist and load"
  (format #t "Testing package manifests...~%")
  (let ((modules-dir (string-append (getenv "HOME") "/.config/guix/manifests/modules"))
        (manifests '("virtualization.scm"
                    "base-tools.scm"
                    "version-control.scm"
                    "editors.scm"
                    "rust-dev.scm"
                    "containers.scm")))
    (for-each
      (lambda (manifest)
        (let ((path (string-append modules-dir "/" manifest)))
          (format #t "  Checking ~a... " manifest)
          (if (file-exists? path)
              (catch 'misc-error
                (lambda ()
                  (load path)
                  (format #t "OK~%"))
                (lambda (key . args)
                  (format #t "LOAD ERROR: ~a~%" args)))
              (format #t "MISSING~%"))))
      manifests)))

(define (test-vm-scripts)
  "Test that VM management scripts are accessible"
  (format #t "Testing VM scripts...~%")
  (let ((scripts '("vm-setup.scm")))
    (for-each
      (lambda (script)
        (let ((path (string-append (getenv "HOME") "/personal/projects/taiwan-garden/scripts/" script)))
          (format #t "  Checking ~a... " script)
          (if (and (file-exists? path)
                   (access? path X_OK))
              (format #t "OK~%")
              (format #t "MISSING/NOT EXECUTABLE~%"))))
      scripts)))

(define (test-directory-structure)
  "Test that required directories exist or can be created"
  (format #t "Testing directory structure...~%")
  (let ((dirs '("/home/flame/.config/guix/manifests/modules"
               "/home/flame/.config/guix/home-services"
               "/home/flame/.config/guix/packages"
               "/home/flame/personal/projects/taiwan-garden/scripts")))
    (for-each
      (lambda (dir)
        (format #t "  Checking ~a... " dir)
        (if (file-exists? dir)
            (if (file-is-directory? dir)
                (format #t "OK~%")
                (format #t "EXISTS BUT NOT DIRECTORY~%"))
            (format #t "MISSING~%")))
      dirs)))

(define (test-home-config-syntax)
  "Test that the home configuration has valid syntax"
  (format #t "Testing home configuration syntax...~%")
  (let ((config-path (string-append (getenv "HOME") "/.config/guix/home-complete-final.scm")))
    (format #t "  Checking ~a... " config-path)
    (catch 'misc-error
      (lambda ()
        ;; Try to read and evaluate the configuration
        (with-input-from-file config-path
          (lambda ()
            (let ((config (read)))
              (format #t "SYNTAX OK~%")
              ;; Additional validation could go here
              )))
        (format #t "  Configuration appears valid~%"))
      (lambda (key . args)
        (format #t "SYNTAX ERROR: ~a~%" args)))))

(define (run-all-tests)
  "Run all configuration tests"
  (format #t "Taiwan Garden Guix Configuration Tests~%")
  (format #t "=====================================~%~%")
  
  (test-directory-structure)
  (newline)
  
  (test-package-manifests)
  (newline)
  
  (test-module-loads)
  (newline)
  
  (test-vm-scripts)
  (newline)
  
  (test-home-config-syntax)
  (newline)
  
  (format #t "Test Summary:~%")
  (format #t "- If all tests pass, configuration should be safe to apply~%")
  (format #t "- Run: guix home reconfigure ~/.config/guix/home-complete-final.scm~%")
  (format #t "- Then: ./scripts/vm-setup.scm init~%"))

;; Main execution
(match (command-line)
  ((_ "modules") (test-module-loads))
  ((_ "manifests") (test-package-manifests))
  ((_ "scripts") (test-vm-scripts))
  ((_ "syntax") (test-home-config-syntax))
  ((_ "dirs") (test-directory-structure))
  (_ (run-all-tests)))