/**
 * @file Main extension logic for the "Class Sync - Professor" VS Code extension.
 * This file contains the activation logic and command definitions for the professor's workflow.
 * @author Afonso Miguel & Gemini
 * @version 1.0.0
 */

import * as vscode from 'vscode';
import { exec, ExecException } from 'child_process';
import * as fs from 'fs';
import * as path from 'path';

/**
 * Executes a shell command within the current workspace folder and shows a progress notification.
 * @param command The shell command to execute.
 * @param progressTitle The title to display in the progress notification UI.
 * @returns A Promise that resolves with the standard output (stdout) of the command upon success.
 */
function runCommand(command: string, progressTitle: string): Promise<string> {
    return new Promise((resolve, reject) => {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (!workspaceFolder) {
            return reject('Please open a project folder first.');
        }
        vscode.window.withProgress({
            location: vscode.ProgressLocation.Notification,
            title: progressTitle,
            cancellable: false
        }, async (progress) => {
            exec(command, { cwd: workspaceFolder }, (error: ExecException | null, stdout: string, stderr: string) => {
                if (error) {
                    console.error(`Execution error object:`, error);
                    return reject(error);
                }
                console.log(`Command output: ${stdout}`);
                return resolve(stdout);
            });
        });
    });
}

/**
 * The main entry point for the extension. This function is called only once
 * when the extension is activated.
 * @param context The extension context provided by VS Code.
 */
export function activate(context: vscode.ExtensionContext) {

    console.log('The "Class Sync - Professor" extension is now active.');

    // --- STATUS BAR BUTTON VISIBILITY LOGIC ---

    // 1. Create the two Status Bar buttons with the new, branded text.
    const setupButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    setupButton.command = 'class-sync.professorSetup';
    setupButton.text = `$(sync) Class Sync: Setup`;
    setupButton.tooltip = 'Run the initial setup for a new class repository';
    context.subscriptions.push(setupButton);

    const syncButton = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 101);
    syncButton.command = 'class-sync.professorSync';
    syncButton.text = `$(sync) Class Sync: Push`;
    syncButton.tooltip = 'Push updates to students';
    context.subscriptions.push(syncButton);

    /**
     * Checks if the current folder is a Git repository and shows/hides the appropriate buttons.
     */
    function updateStatusBarVisibility() {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (workspaceFolder) {
            const gitPath = path.join(workspaceFolder, '.git');
            if (fs.existsSync(gitPath)) {
                // If it's a Git repo, show the Push button and hide the Setup button.
                syncButton.show();
                setupButton.hide();
            } else {
                // If not, show the Setup button and hide the Push button.
                setupButton.show();
                syncButton.hide();
            }
        } else {
            // If no folder is open, hide both.
            setupButton.hide();
            syncButton.hide();
        }
    }

    // 2. Update button visibility when the extension starts...
    updateStatusBarVisibility();

    // 3. ...and whenever the user opens or closes a folder.
    context.subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(() => updateStatusBarVisibility()));


    // --- COMMAND DEFINITIONS ---

    /**
     * Registers the command for the professor's initial setup.
     */
    const professorSetup = vscode.commands.registerCommand('class-sync.professorSetup', async () => {
        try {
            const repoName = await vscode.window.showInputBox({
                prompt: 'Enter the repository name',
                placeHolder: 'e.g., class-repo (must be created and empty on GitHub first)'
            });
            if (!repoName) { return; }

            const userName = "Afonso Miguel";
            const userEmail = "afonso.miguel@pucpr.br";
            const repoUrl = `https://github.com/afmiguel/${repoName}.git`;

            await runCommand(`git config --global user.name "${userName}"`, 'Configuring user name...');
            await runCommand(`git config --global user.email "${userEmail}"`, 'Configuring email...');
            vscode.window.showInformationMessage(`Git configured globally for: ${userName}`);
            
            await runCommand('git init', 'Initializing local repository...');
            try {
                await runCommand('git remote remove origin', 'Cleaning up old remote configurations...');
            } catch (error) {
                console.log("No old 'origin' remote to remove, which is normal.");
            }
            await runCommand(`git remote add origin ${repoUrl}`, 'Connecting to the remote repository...');
            await runCommand('git add .', 'Adding files...');
            await runCommand('git commit --allow-empty -m "Initial commit from Class Sync"', 'Making initial commit...');
            const branchName = (await runCommand('git branch --show-current', 'Checking current branch...')).trim();
            await runCommand(`git push -u origin ${branchName}`, 'Pushing initial project...');

            vscode.window.showInformationMessage(`Repository configured and pushed successfully!`);
            
            // 4. After a successful setup, update the button visibility immediately.
            updateStatusBarVisibility();

        } catch (error: any) {
            vscode.window.showErrorMessage(`An error occurred: ${error.message || error}`);
        }
    });

    /**
     * Registers the command for the professor to quickly push an update.
     */
    const professorSync = vscode.commands.registerCommand('class-sync.professorSync', async () => {
        try {
            // First, check if there are any changes to commit.
            const status = await runCommand('git status --porcelain', 'Checking for changes...');
            if (status.trim() === '') {
                vscode.window.showInformationMessage('No new changes to send.');
                return;
            }
            
            await runCommand('git add .', 'Adding changes...');
            await runCommand('git commit -m "Update from professor"', 'Committing changes...');
            await runCommand('git push', 'Pushing updates...'); 
            
            vscode.window.showInformationMessage('Update pushed successfully!');
        } catch (error: any) {
            vscode.window.showErrorMessage(`Failed to push update: ${error.message || error}`);
        }
    });

    context.subscriptions.push(professorSetup, professorSync);
}

/**
 * This function is called when the extension is deactivated.
 */
export function deactivate() {}