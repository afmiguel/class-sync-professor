/**
 * @file Main extension logic for the "Class Sync - Professor" VS Code extension.
 * This file contains the activation logic and command definitions for the professor's workflow.
 * @author Afonso Miguel & Gemini
 * @version 1.3.0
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
 * Generates a compact and unique alphanumeric code (base 36) from a Date object.
 * @param targetDate The Date object for which the code will be generated.
 * @returns A base-36 string representing the date (e.g., "kde7a1z").
 */
function generateUniqueCode(targetDate: Date): string {
    const EPOCH = new Date('2000-01-01T00:00:00Z');
    const differenceInMs = targetDate.getTime() - EPOCH.getTime();
    const totalSeconds = Math.floor(differenceInMs / 1000);
    return totalSeconds.toString(36);
}


/**
 * The main entry point for the extension.
 * @param context The extension context provided by VS Code.
 */
export function activate(context: vscode.ExtensionContext) {

    console.log('The "Class Sync - Professor" extension is now active.');

    // --- LÓGICA DE VISIBILIDADE APRIMORADA ---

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
     * Checks if the workspace is a Git repo AND has a remote configured to decide which button to show.
     */
    async function updateStatusBarVisibility() {
        const workspaceFolder = vscode.workspace.workspaceFolders?.[0]?.uri.fsPath;
        if (workspaceFolder) {
            const gitPath = path.join(workspaceFolder, '.git');
            if (fs.existsSync(gitPath)) {
                // The folder is a Git repo. Now, check if it has a remote 'origin'.
                try {
                    // This command will succeed if 'origin' exists, and fail if it doesn't.
                    await runCommand('git remote get-url origin', '');
                    // If we get here, the remote exists. Show the PUSH button.
                    syncButton.show();
                    setupButton.hide();
                } catch (error) {
                    // If the command fails, the remote doesn't exist. Show the SETUP button.
                    setupButton.show();
                    syncButton.hide();
                }
            } else {
                // If .git folder doesn't exist, show the SETUP button.
                setupButton.show();
                syncButton.hide();
            }
        } else {
            // If no folder is open, hide both.
            setupButton.hide();
            syncButton.hide();
        }
    }
    
    updateStatusBarVisibility();
    context.subscriptions.push(vscode.workspace.onDidChangeWorkspaceFolders(async () => await updateStatusBarVisibility()));

    // --- COMMAND DEFINITIONS ---

    const professorSetup = vscode.commands.registerCommand('class-sync.professorSetup', async () => {
        try {
            const suggestedRepoName = `class_${generateUniqueCode(new Date())}`;
            const repoName = await vscode.window.showInputBox({
                prompt: 'Enter the repository name',
                placeHolder: 'e.g., class-repo (must be created and empty on GitHub first)',
                value: suggestedRepoName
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
            
            await updateStatusBarVisibility();

        } catch (error: any) {
            vscode.window.showErrorMessage(`An error occurred: ${error.message || error}`);
        }
    });

    const professorSync = vscode.commands.registerCommand('class-sync.professorSync', async () => {
        try {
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

export function deactivate() {}